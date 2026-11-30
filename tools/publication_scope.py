"""Exact client/firmware publication scope; no credentials or device operations."""
from pathlib import Path
import hashlib, json, zipfile, struct, sys
import re
import subprocess

# Device discovery uses executable wire identities. Signed package targets are
# a separate, fixed namespace; neither is inferred from product/display names.
EXECUTABLE_IDENTITIES = {
    'gr5331_zkel': ('gr5331_zkel', 'gr5331_zkc21v', 'layout-v1'),
    'gr551x_zkel': ('gr551x_zkel', 'gr551x_zkc42v', 'layout-v1'),
    'gr551x_zkel_internal': ('gr5513_zkel_internal', 'gr5513_zkel_internal', 'layout-v1'),
    'om6626_zkel': ('om6626_zkcxxb', 'om6626_zkcxxb', 'layout-v1'),
    'tlsr8359_hsel': ('tlsr8359_hanshow', 'tlsr8359_hanshow', 'layout-v1'),
    'nrf52832_priceetag': ('nrf52832_priceetag', 'nrf52832_priceetag', 'N3V1'),
    'nrf52811_aesl': ('aesl22_nrf', 'aesl22_nrf', 'N1V1'),
    'da14585_aesl': ('da14585_aesl', 'da14585_aesl', 'DAV1'),
}

def executable_target(build_target):
    if build_target not in EXECUTABLE_IDENTITIES:
        raise ValueError('Unknown executable firmware target')
    wire, _, layout = EXECUTABLE_IDENTITIES[build_target]
    return dict(boardId=wire, family=wire, protocolVersion=16, layout=layout, compatibilityEpoch=1)

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

def artifacts(release):
    values=[a for c in release['components'].values() for a in c['artifacts']]
    values += [a for f in release.get('firmware',[]) for a in f['artifacts']]
    values += release.get('sourceMaterials',[])
    if release.get('firmwareBundle'):
        values.append(release['firmwareBundle'])
    result={}
    for a in values:
        if a['name'] in result and result[a['name']]!=a:raise ValueError('Conflicting release attachment')
        result[a['name']]=a
    return list(result.values())

def tagged_programmer_inventory(repo, release_tag):
    from basic_release import INVENTORY
    if not re.fullmatch(r'v\d+\.\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.+-]+)?', release_tag):
        raise ValueError('Invalid published release tag')

    def blob(path):
        return subprocess.run(
            ['git', 'cat-file', 'blob', f'refs/tags/{release_tag}:{path}'],
            cwd=repo, check=True, capture_output=True,
        ).stdout

    try:
        for name in ('firmware/manifest.json', 'releases/record.json'):
            if blob(name) != (repo / name).read_bytes():
                raise ValueError(f'Published {name} differs from its tagged snapshot')
        return blob(INVENTORY)
    except subprocess.CalledProcessError as error:
        raise ValueError(f'Published snapshot is unavailable for {release_tag}') from error


def firmware_binding(repo, record, release, manifest, *, repository_only=False):
    selected=release.get('firmware',[])
    bundle = release.get('firmwareBundle')
    if bundle != manifest.get('firmwareBundle'):
        raise ValueError('Firmware bundle differs between manifest and record')
    if bundle and (not selected or manifest.get('edition') != 'basic' or
                       bundle.get('type') != 'firmware-bundle' or
                       bundle.get('name') != f"InkTag-BASIC-{manifest['version']}-firmware.zip"):
        raise ValueError('Invalid BASIC firmware bundle identity')
    if not selected:return {}
    if record.get('firmwareEnabled') is not True or manifest.get('releaseTag')!=release['releaseTag']:
        raise ValueError('New explicit firmware publication policy is required')
    boards={b['buildTarget']:b for b in manifest['boards'] if b.get('artifacts')}
    tools={t['buildTarget']:t for t in manifest.get('programmerTools',[])}
    published_inventory = None
    if repository_only and manifest.get('edition') == 'basic' and release.get('published') is True:
        from basic_release import INVENTORY
        published_inventory = tagged_programmer_inventory(repo, release['releaseTag'])
    result={}
    for item in selected:
        target=item['buildTarget'];board=boards.get(target);tool=tools.get(target)
        if target in result or not board or not tool:raise ValueError('Unknown/duplicate firmware target or missing tools')
        if (item['target'] != executable_target(target) or
            item['signaturePolicy'].get('packageBoard') != EXECUTABLE_IDENTITIES[target][1]):
            raise ValueError('Device wire identity and signed package target must match their separate contracts')
        fields=('target','version','releaseVersion','signaturePolicy','pairing')
        if manifest.get('edition') == 'basic':
            from basic_release import basic_policy
            if item.get('edition') != 'basic' or item['signaturePolicy'] != basic_policy(target):
                raise ValueError('BASIC publication requires the exact unsigned package policy')
        if any(item[k]!=board['publication'][k] for k in fields):raise ValueError('Firmware scope differs from native manifest')
        expected={k:tool[k] for k in ('toolsVersion','inventory','bytes','sha256')}
        if item['programmerInventory']!=expected:raise ValueError('Firmware programmer inventory differs')
        if published_inventory is None:
            inventory = (repo / expected['inventory']).read_bytes()
        elif expected['inventory'] == INVENTORY:
            inventory = published_inventory
        else:
            raise ValueError('Unexpected BASIC programmer inventory path')
        if len(inventory) != expected['bytes'] or hashlib.sha256(inventory).hexdigest() != expected['sha256']:
            raise ValueError('Programmer inventory bytes changed')
        native={(a['type'],a['name']):(a['bytes'],a['sha256']) for a in board['artifacts']}
        actual={(a['type'],a['name']):(a['bytes'],a['sha256']) for a in item['artifacts']}
        if native!=actual or {a['type'] for a in item['artifacts']}!={'ota','full'} or len(item['artifacts'])!=2:
            raise ValueError('OTA/complete firmware pair differs')
        if manifest.get('edition') == 'basic':
            ota, = (a for a in item['artifacts'] if a['type']=='ota')
            path, = (a['repositoryPath'] for a in board['artifacts'] if a['type']=='ota')
            if ota.get('repositoryPath') != path:
                raise ValueError('Browser OTA file differs from the approved attachment')
        result[target]={k:item[k] for k in ('target','version','releaseVersion','buildId','signaturePolicy','pairing','programmerInventory','artifacts')}
        if 'edition' in item:
            result[target]['edition']=item['edition']
    if set(result)!=set(boards):raise ValueError('Approved firmware selection must exactly match the manifest')
    # Existing inventories bind every tool file; reject a changed backend even
    # when the high-level inventory row was left untouched.
    if manifest.get('edition') == 'basic':
        from basic_release import native_inventory
        paths=native_inventory(repo)
        if any(paths.get(a.get('repositoryPath')) != a['sha256'] for b in boards.values() for a in b['artifacts']):
            raise ValueError('Firmware missing from the verified distribution inventory')
        errors=[]
    else:
        from firmware_inventory import programmer_files
        _,errors=programmer_files(repo,manifest,require_assets=False)
    if errors:raise ValueError('; '.join(errors))
    return result

def verify_firmware_bytes(repo, release, assets):
    if not release.get('firmware'):return
    sys.path.insert(0,str(repo/'cli/src'))
    from inktag_cli.ota import inspect_package
    for item in release['firmware']:
        refs={a['type']:a for a in item['artifacts']};ota=assets/refs['ota']['name'];full=assets/refs['full']['name']
        for path,ref in ((ota,refs['ota']),(full,refs['full'])):
            if path.stat().st_size!=ref['bytes'] or sha(path)!=ref['sha256']:raise ValueError('Firmware bytes changed')
        if item.get('edition') == 'basic':
            from basic_release import inspect_basic_pair
            actual=inspect_basic_pair(repo,item['buildTarget'],ota,full)
            if any(item[key]!=actual[key] for key in actual):
                raise ValueError('BASIC firmware bytes differ from the target, version or pairing in the record')
            continue
        info=inspect_package(ota)
        if info.board!=item['signaturePolicy']['packageBoard']:raise ValueError('Signed firmware family differs from approved target')
        release_version=int(info.details.get('releaseVersion',info.version))
        layout=info.details.get('signedLayout',info.details.get('layout'))
        if (release_version!=item['releaseVersion'] or info.details.get('compatibilityEpoch')!=item['target']['compatibilityEpoch']
            or layout!=item['target']['layout']):raise ValueError('Signed firmware version/layout/epoch differs from approved target')
        version=[int(n) for n in item['version'].split('.')]
        native_release=(release_version & 65535) if info.transport=='nordic' else release_version
        if len(version) not in (3,4) or version[0]*10000+version[1]*100+version[2]!=native_release:
            raise ValueError('Published version does not match the authenticated firmware release')
        if full.suffix=='.zip':
            with zipfile.ZipFile(full) as z:
                if z.read('app-ota.zip')!=ota.read_bytes():raise ValueError('Complete firmware embeds a different OTA')
        else:
            data=full.read_bytes();size=struct.unpack_from('<I',data,0x4004)[0]
            native=data[0x4000:0x4040+size];incoming=ota.read_bytes()
            # SDK6's fixed installed bank is1; a SUOTA package has role0xff.
            # Exactly that one header byte differs. Signed payload and every
            # other header byte must match; never normalize CRC/code/context.
            if native[3]!=1 or incoming[3]!=0xff or native[:3]+native[4:]!=incoming[:3]+incoming[4:]:raise ValueError('DA complete firmware embeds a different App')
        expected={'otaSha256':refs['ota']['sha256'],'fullSha256':refs['full']['sha256'],'embeddedOtaSha256':refs['ota']['sha256']}
        if full.suffix!='.zip':expected.update(nativeHeaderRoles={'ota':255,'full':1},signedApplicationSha256=hashlib.sha256(ota.read_bytes()[64:]).hexdigest())
        if item['pairing']!=expected:
            raise ValueError('Incomplete OTA/complete firmware pairing binding')
