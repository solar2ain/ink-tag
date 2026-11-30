"""DA14585 Full programming with independent readback."""
import argparse
import atexit
from datetime import datetime
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import subprocess
import re
import runpy
import time
import uuid

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('inktag_da_full_core', HERE/'da14585-full-transaction.py')
core = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = core
spec.loader.exec_module(core)


def digest(data): return hashlib.sha256(data).hexdigest()


def check_tool_closure():
    root=HERE.parents[1]
    manifest=root/'tool-manifest.json'
    if not manifest.exists():
        if not (root/'tools/build/source-files.json').is_file():
            raise ValueError('Programmer manifest missing; no source-checkout fallback')
        return
    value=json.loads(manifest.read_text(encoding='utf-8'))
    if (value.get('format')!='DA-programmer-tools-v1' or value.get('kind')!='tools-only' or
            value.get('buildTarget')!='da14585_aesl' or value.get('firmwareIncluded') is not False):
        raise ValueError('Wrong programmer manifest')
    for name,entry in value['files'].items():
        relative=Path(name)
        if relative.is_absolute() or '..' in relative.parts or ':' in name or '\\' in name:
            raise ValueError('Unsafe programmer manifest path')
        data=core.plain(root/relative).read_bytes()
        if len(data)!=entry['bytes'] or digest(data)!=entry['sha256']:
            raise ValueError('Programmer dependency changed: '+name)


def terminal_colour():
    if 'NO_COLOR' in os.environ or not sys.stdout.isatty():
        return False
    if os.name != 'nt':
        return True
    import ctypes
    from ctypes import wintypes

    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.GetStdHandle.argtypes = [wintypes.DWORD]
    kernel.GetStdHandle.restype = wintypes.HANDLE
    kernel.GetConsoleMode.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    kernel.SetConsoleMode.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    handle = kernel.GetStdHandle(-11)  # stdout; BAT redirects stderr to the startup log.
    mode = wintypes.DWORD()
    if not kernel.GetConsoleMode(handle, ctypes.byref(mode)):
        return False
    if mode.value & 4:
        return True
    if kernel.SetConsoleMode(handle, mode.value | 4):
        atexit.register(kernel.SetConsoleMode, handle, mode.value)
        return True
    return False


def log(message, level='INFO'):
    colours = {'INFO': '36', 'SUCCESS': '32', 'WARNING': '33', 'ERROR': '31'}
    stamp = datetime.now().astimezone().isoformat(sep=' ', timespec='seconds')
    clean = re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', str(message))
    for line in clean.splitlines():
        line = re.sub(r'[\x00-\x1f\x7f]', ' ', line)
        text = f'[{stamp}] [{level}] {line}'
        if terminal_colour():
            text = f'\x1b[{colours[level]}m{text}\x1b[0m'
        print(text, flush=True)


def print_stage(title, level='INFO'):
    print()
    log(f'-------------------- {title} --------------------', level)


def progress_bar(caption, percent):
    filled = int(percent // 5)
    log(f'{caption} [{"#" * filled}{"-" * (20 - filled)}] {percent:g}%')


def label(language, english, chinese):
    return chinese if language == 'zh' else english


STAGES = {
    'CONFIRMED INPUT SNAPSHOTS': ('Save confirmed inputs', '保存已确认的物料'),
    'EXACT TARGET READINESS': ('Check the selected J-Link and target', '检测所选 J-Link 和目标设备'),
    'NECESSARY IMMUTABLE CAPTURE': ('Read available factory and OTP records', '读取可用的厂区与 OTP 记录'),
    'PREPARE DEFAULTS / BOTH RECOVERY PAGES': ('Prepare the device image', '准备本机烧录镜像'),
    'SINGLE PROTECTED PROGRAM TRANSACTION': ('Write external SPI Flash', '写入外置 SPI Flash'),
    'INDEPENDENT COMPLETE READBACK': ('Verify independent readback', '独立回读校验'),
    'SOLE FINAL START': ('Start the application', '启动应用'),
}


def terminal_progress(language):
    buckets = {}
    captions = {'Programming': ('Write', '写入'), 'Verifying': ('Readback', '回读校验')}
    last_wait = None

    def show(text):
        nonlocal last_wait
        if text.startswith('FULL_STAGE: '):
            stage = STAGES.get(text.removeprefix('FULL_STAGE: '))
            if stage:
                print_stage(label(language, *stage))
        elif text.startswith('TARGET_DETECTED: '):
            log(label(language, 'Detected ', '已检测到 ') + text.removeprefix('TARGET_DETECTED: '), 'SUCCESS')
        elif text.startswith('Readiness attempt '):
            reason = text.split(' refused: ', 1)[-1]
            if last_wait != reason:
                log(label(language, 'Waiting for the target (Ctrl+C cancels)', '正在等待目标设备（Ctrl+C 取消）'), 'WARNING')
                log(reason, 'WARNING')
                last_wait = reason
        elif text.startswith('WARNING: '):
            log(text.removeprefix('WARNING: '), 'WARNING')
        else:
            match = re.fullmatch(r'(Programming|Verifying) (\d+(?:\.\d+)?)%', text)
            if match:
                phase, value = match.groups()
                percent = float(value)
                bucket = int(percent // 10)
                # A full bar is displayed only after readback, start and close succeed.
                if percent < 100 and bucket > buckets.get(phase, -1):
                    buckets[phase] = bucket
                    progress_bar(label(language, *captions[phase]), percent)
    return show


def show_result(args, result):
    if args.json or args.dry_run:
        print(json.dumps(result))
        return
    language = args.language
    if result.get('status') == 'cancelled':
        print_stage(label(language, 'Cancelled.', '已取消。'), 'WARNING')
        return
    if result['success']:
        progress_bar(label(language, 'Write', '写入'), 100)
        progress_bar(label(language, 'Readback', '回读校验'), 100)
        print_stage(label(language, 'Write and readback verified', '烧录和回读校验完成'), 'SUCCESS')
        scope = label(language, 'complete 256 KiB window', '完整 256 KiB 窗口')
        if result['readbackScope'] == 'writable-ranges-only':
            scope = label(language, 'writable ranges; protected factory pages skipped', '可写区域，厂区已跳过')
        log(label(language, 'Readback scope: ', '回读范围：') + scope)
        checksum = label(language, 'Compared image SHA-256: ', '比对镜像 SHA-256：')
        log(checksum + result['readbackSha256'])
        if result['readbackScope'] == 'writable-ranges-only':
            log(label(language, 'The digest includes placeholders for the skipped pages.', '摘要计算包含跳过页的占位字节。'))
    else:
        print_stage(label(language, 'Flash failed', '烧录失败'), 'ERROR')
        exchange = result.get('failedHelperExchange')
        if exchange:
            flash_address = f"0x{exchange['address']:05X}"
            log(label(language, 'Failed helper exchange at Flash ', '失败操作对应 Flash 地址：') +
                flash_address + f" ({exchange['phase']})", 'ERROR')
            if exchange['commitAttempted'] is False:
                log(label(language, 'The failing helper command was not committed.',
                          '本次失败的 helper 命令未提交。'), 'WARNING')
        for error in (result.get('error'), result.get('cleanupError')):
            if error:
                log(error, 'ERROR')
        if result.get('noReplay'):
            log(label(language, 'No automatic retry of the write.', '不会自动重试写入。'), 'WARNING')
    receipt = args.output.resolve() / 'result.json'
    if result.get('failedStage') != 'initial' and receipt.is_file():
        log(label(language, 'Result and evidence: ', '结果与证据：') + str(receipt))


def ask(prompt):
    # On a Windows console input(prompt) can write through redirected stderr.
    print(prompt, end='', flush=True)
    return input()


def choose_config(language='en', strict=False):
    print_stage('选择主板和屏幕' if language == 'zh' else 'SELECT BOARD AND SCREEN')
    load=core.production_validators(require_target_defaults=False)[1]
    presets=[]
    for path in sorted((HERE.parent/'configs').glob('*.toml'),key=lambda p:p.stem):
        plan=load(path,'DA14585')
        presets.append(path)
        screen=plan['screen']
        print(f"{len(presets)}. {plan['board_marking']} / {plan['product']} / "
              f"{screen['ic']} {screen['width']}x{screen['height']} {screen['color']}, recipe {screen['recipe']}")
    if not presets:raise ValueError('没有找到随附主板配置。' if language=='zh' else 'No supported bundled board configurations')
    print('型号别名用于识别配置，请核对实际主板和屏幕。' if language=='zh' else 'Model aliases identify the preset; verify the actual board and panel.')
    while True:
        choice=ask('选择主板／屏幕编号（空输入取消）：' if language=='zh' else 'Select board/panel number (empty cancels): ').strip()
        if not choice:return None
        if choice.isdecimal() and 1<=int(choice)<=len(presets):return presets[int(choice)-1]
        if strict:raise ValueError('主板编号无效，请重新启动并选择列出的编号。' if language=='zh' else 'Invalid board number; restart and select a listed number.')
        print('Select one of the listed numbers.')


def choose_firmware(language):
    entry=HERE.parent
    folders=(entry,entry/'firmware',HERE.parents[1]/'firmware',HERE.parents[1]/'full')
    verify=core.production_validators(require_target_defaults=False)[0]
    candidates=[]
    for path in sorted({p for folder in folders for pattern in ('*.bin','*.img') for p in folder.glob(pattern) if p.is_file()}):
        try:verify(core.plain(path).read_bytes())
        except ValueError:continue
        candidates.append(path)
    if len(candidates)==1:
        log(label(language, 'Using Full firmware: ', '自动使用完整 Full 固件：') + str(candidates[0]))
        return candidates[0]
    if candidates:
        for number,path in enumerate(candidates,1):print(f'{number}. {path}')
        value=ask('选择完整 Full 固件编号（空输入取消）：' if language=='zh' else 'Select Full firmware number (empty cancels): ').strip()
        if not value:return None
        if not value.isdecimal() or not 1<=int(value)<=len(candidates):raise ValueError('固件编号无效。' if language=='zh' else 'Invalid firmware number')
        return candidates[int(value)-1]
    print('没有有效的随附 Full，请在文件对话框选择完整 Full。' if language=='zh' else 'No valid adjacent Full; select a complete Full in the file dialog.',flush=True)
    title='DA14585 完整 Full 固件' if language=='zh' else 'DA14585 Full firmware'
    return choose_file(title, 'Full firmware (*.bin;*.img)|*.bin;*.img')


def choose_file(title, file_filter):
    command=("[Console]::OutputEncoding=New-Object Text.UTF8Encoding($false); "
             "Add-Type -AssemblyName System.Windows.Forms; $d=New-Object Windows.Forms.OpenFileDialog; "
             f"$d.Title='{title}'; $d.Filter='{file_filter}'; "
             "if($d.ShowDialog() -eq 'OK'){[Console]::Write($d.FileName)}; $d.Dispose()")
    result=subprocess.run(['powershell.exe','-NoLogo','-NoProfile','-STA','-Command',command],capture_output=True,encoding='utf-8')
    if result.returncode:raise ValueError('Windows file picker failed: '+result.stderr.strip())
    return Path(result.stdout.strip()) if result.stdout.strip() else None


def prompt_path(message,language='en'):
    value=ask(message+('（空输入取消）：' if language=='zh' else ' (empty cancels): ')).strip().strip('"')
    return Path(value) if value else None


def select_usb_probe(executable, language):
    fixed=runpy.run_path(str(HERE/'da14585-full-backend.py'))
    executable=executable or str(fixed['DLL'].with_name('JLink.exe'))
    fixed['verify_local_backend_inputs'](executable)
    announced_wait = False
    with tempfile.TemporaryDirectory(prefix='inktag-da-probes-') as folder:
        commands=Path(folder)/'usb.jlink'
        commands.write_text('ShowEmuList USB\nexit\n', encoding='ascii')
        while True:
            result=subprocess.run([executable,'-NoGui','1','-AutoConnect','0','-CommanderScript',str(commands)],
                capture_output=True,timeout=8,creationflags=subprocess.CREATE_NO_WINDOW)
            if result.returncode: raise RuntimeError('Could not list USB J-Link probes; no target accessed')
            output=result.stdout+result.stderr
            serials=sorted({value.decode('ascii') for value in re.findall(
                rb'(?im)^\s*J-Link\[\d+\]:\s*Connection:\s*USB,\s*Serial number:\s*([0-9]{4,16})(?=\s|,|$)',output)})
            if serials:break
            if not announced_wait:
                print_stage(label(language, 'Waiting for USB J-Link (Ctrl+C cancels)', '正在等待 USB J-Link（Ctrl+C 取消）'), 'WARNING')
                announced_wait = True
            time.sleep(1)
    if len(serials)==1:return serials[0]
    for index,serial in enumerate(serials,start=1): print(f'{index}. J-Link {serial}')
    choice=ask('选择 J-Link 序号（回车取消）：' if language=='zh' else 'Select J-Link number (Enter cancels): ').strip()
    if not choice:raise KeyboardInterrupt
    if not choice.isascii() or not choice.isdecimal() or not 1<=int(choice)<=len(serials):
        raise ValueError('Select a listed J-Link number; no target accessed')
    return serials[int(choice)-1]


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--action', choices=['flash'], default='flash')
    parser.add_argument('--firmware','-Firmware',type=Path)
    parser.add_argument('--config','-Config',type=Path)
    parser.add_argument('--output','-Output',type=Path,help='New transaction evidence directory')
    parser.add_argument('--helper','-Helper',type=Path,help='Use an explicit copy of the bundled SRAM helper (same SHA-256 required)')
    parser.add_argument('--jlink-exe','-JLinkExe',default='')
    parser.add_argument('--serial','-Serial',default='')
    parser.add_argument('--yes','-Yes',action='store_true')
    parser.add_argument('--dry-run','-DryRun',action='store_true')
    parser.add_argument('--json','-Json',action='store_true',help='Emit a machine-readable result; use explicit inputs and -Yes when writing')
    parser.add_argument('-Help',action='help')
    parser.add_argument('--language',choices=['en','zh'],default='en')
    parser.add_argument('--guided',action='store_true',help='Interactive Explorer launch; Full selection precedes board selection')
    args=parser.parse_args(argv)
    def cancelled(**fields):
        show_result(args, dict(status='cancelled', deviceAccess=False, **fields))
        return 0

    try:
        if args.json:
            if args.guided or not (args.firmware and args.config):
                raise ValueError('-Json requires explicit input paths')
            if not args.dry_run and not args.yes:
                raise ValueError('-Json requires -Yes when writing')
        check_tool_closure()
        portable_full = not core.production_writer_available()
        if portable_full and not args.dry_run and args.yes and not args.serial:
            raise ValueError(label(args.language, 'Provide -Serial for unattended Full flashing.',
                                   '自动确认 Full 烧录时请使用 -Serial 指定探针。'))
        if args.guided:
            print_stage('DA14585 完整刷机' if args.language == 'zh' else 'DA14585 FULL FLASHING')
            print(('DA14585 完整刷机：连接 J-Link 的 SWDIO、SWCLK、GND，按板卡要求供电。\n需要 Python 3.12+、SEGGER J-Link 7.88j，SRAM helper 已随包提供。\n流程：选择 Full → 主板 → 确认清理范围（默认否）→ 等待设备 → 校验身份、写入、回读。\n同意前不等待或探测设备；同意后持续等待明确未连接的设备，Ctrl+C 取消。只能使用完整 DAV1 Full，不能用单独 App 或 OTA；空输入取消选择。' if args.language=='zh' else
                'DA14585 Full installation: connect J-Link SWDIO, SWCLK and GND; power the board as specified.\nRequires Python 3.12+, SEGGER J-Link 7.88j and the bundled SRAM helper.\nFlow: Full firmware -> board -> cleanup confirmation (default No) -> wait for device -> identity checks/write/read back.\nNo device waiting or discovery before consent. After consent, known-absent discovery waits indefinitely; Ctrl+C cancels. Use a complete DAV1 Full, never a standalone App or OTA; empty input cancels selection.'),flush=True)
            if not args.firmware:
                args.firmware=choose_firmware(args.language)
                if args.firmware is None:
                    return cancelled()
            # Reject App/OTA/corruption before asking for a board. The normal
            # combined verification still runs after selecting the configuration.
            core.production_validators(require_target_defaults=False)[0](core.plain(args.firmware).read_bytes())
            if not args.config:
                args.config=choose_config(args.language,strict=True)
                if args.config is None:
                    return cancelled()
        if not args.output:
            args.output = Path(tempfile.gettempdir()) / 'InkTag' / ('da14585-' + uuid.uuid4().hex[:12])
        required = ('config', 'firmware')
        missing = not (args.firmware and args.config)
        if missing and args.yes:
            raise ValueError('Automated mode requires explicit -Firmware and -Config')
        interactive = args.guided or missing
        firmware_prompt = label(args.language, 'DA14585 Full firmware path', '完整 Full 固件路径')
        for name in required:
            if getattr(args,name):continue
            value=choose_config(args.language) if name=='config' else prompt_path(firmware_prompt,args.language)
            if value is None:
                return cancelled(success=False)
            setattr(args,name,value)
        firmware, config = args.firmware, args.config
        review=core.validate_inputs(firmware,config,require_target_defaults=False)
        if not args.dry_run and not args.json:
            language = args.language
            print_stage(label(language, 'Review flash contents', '核对烧录范围'), 'WARNING')
            plan = review['plan']
            log(label(language, 'Board / panel: ', '主板／屏幕：') + plan['board_marking'] + ' / ' + plan['screen']['ic'])
            log(label(language, 'Input image: ', '镜像文件：') + str(firmware.resolve()))
            log(label(language, 'Image SHA-256: ', '镜像 SHA-256：') + review['firmware_sha'])
            log(label(language, 'Configuration SHA-256: ', '配置 SHA-256：') + review['config_sha'])
            if not args.yes:
                log(label(language,
                    'Reinstall defaults and both Recovery pages. Clear settings, time, replay state, supported reset history and the 68 KiB image area. '
                    'Skip the factory pages, OTP and Flash above 256 KiB. Keep available device identity.',
                    '重装默认资源，初始化两页 Recovery 状态。清空设置、时间、回放状态、适用的复位历史和 68 KiB 图片区。'
                    '跳过原厂页、OTP 和 256 KiB 以上的 Flash，保留可读的本机身份。'), 'WARNING')
        if args.dry_run:
            result=dict(status='validated',deviceAccess=False,writeRanges=core.WRITE_RANGES,
                skipRanges=core.PROTECTED,physicalWriterQualified=False,sourceSha256=review['firmware_sha'])
        else:
            # Exact maintained backend with the same pinned helper hash,
            # power/range/probe/ACK/no-replay/independent-readback checks.
            emit = (lambda text: None) if args.json else terminal_progress(args.language)

            def confirm(_warning):
                return ask(label(args.language, 'Continue? [y/N] ', '确认继续？[y/N] '))

            def backend():
                if (interactive or portable_full) and not args.yes and not args.serial:
                    args.serial=select_usb_probe(args.jlink_exe,args.language)
                return core.production_backend(args.serial,portable_full=portable_full,
                    helper_path=core.plain(args.helper) if args.helper else None,
                    jlink_exe=args.jlink_exe,evidence_root=args.output/'commander-readback')
            result=core.run_full(firmware, config, args.output, backend,
                yes=args.yes, serial=args.serial, retry_detect=True, readiness_timeout=0, interval=1,
                confirm=confirm, emit=emit, expected_firmware_sha=review['firmware_sha'],
                expected_config_sha=review['config_sha'])
        show_result(args, result)
        return int(not args.dry_run and not result['success'] and result['status'] != 'cancelled')
    except KeyboardInterrupt:
        if args.json:
            print(json.dumps(dict(success=False, status='interrupted', noReplay=True)))
        else:
            print_stage(label(args.language, 'Interrupted.', '已中止。'), 'WARNING')
            if args.output and (args.output / 'result.json').is_file():
                log(label(args.language, 'Result and evidence: ', '结果与证据：') + str(args.output.resolve() / 'result.json'))
        return 130
    except Exception as error:
        if args.json or args.dry_run:
            print(json.dumps(dict(success=False,error=str(error),noReplay=True)),file=sys.stderr)
        else:
            print_stage(label(args.language, 'Flash failed', '烧录失败'), 'ERROR')
            log(error, 'ERROR')
        return 1


if __name__=='__main__':raise SystemExit(main())
