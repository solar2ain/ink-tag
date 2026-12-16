"""Pack the checked firmware inventory and the built standalone WebUI."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
HASHES = "SHA256SUMS.txt"
PRIVATE = re.compile(rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{36,}")
LOCAL_PATH = re.compile(rb"(?i)(?:[a-z]:[\\/]+(?:Users|Projects)[\\/]|/Users/[^/]{2,30}/Projects/)")
CAPTURE_FILES = {
    "current-factory.bin", "current-stock-data.bin", "private-current-settings.bin",
    "prepared-full.bin", "readback-spans.bin", "flash-uid.json", "write.log",
}
OPTIONAL_ASSET = re.compile(r"optional-(?:kuaile|xiaowei|longcang|zhimang|calligraphy|colorPhoto|pixelCompact|pixelMini|pixelSong)-[0-9a-f]{16}\.js")


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def validate_name(name: str) -> None:
    path = PurePosixPath(name)
    if (not path.parts or path.is_absolute() or path.as_posix() != name or ":" in name or "\\" in name
            or any(part.startswith(".") or part == "__pycache__" for part in path.parts)
            or path.suffix in {".pyc", ".log", ".key", ".pfx"} or path.name in CAPTURE_FILES):
        raise ValueError(f"Unexpected release path: {name}")


def load_release_file(root: Path, name: str) -> bytes:
    validate_name(name)
    path = root / name
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError(f"Release input must be a regular file: {name}")
    data = path.read_bytes()
    if PRIVATE.search(data):
        raise ValueError(f"Credential pattern in release input: {name}")
    return data


def check_firmware_payload(name: str, data: bytes) -> None:
    if LOCAL_PATH.search(data):
        raise ValueError(f"Local workstation path in firmware delivery: {name}")
    if name.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            for member in archive.infolist():
                if member.is_dir():
                    continue
                validate_name(member.filename)
                payload = archive.read(member)
                if PRIVATE.search(payload) or LOCAL_PATH.search(payload):
                    raise ValueError(f"Private data pattern in {name}: {member.filename}")


def firmware_members(root: Path) -> dict[str, bytes]:
    inventory = load_release_file(root, HASHES)
    files = {HASHES: inventory}
    for row in inventory.decode("utf-8").splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  (.+)", row)
        if not match:
            raise ValueError("Invalid firmware inventory line")
        checksum, name = match.groups()
        if name in files:
            raise ValueError(f"Repeated firmware inventory path: {name}")
        data = load_release_file(root, name)
        if digest(data) != checksum:
            raise ValueError(f"Firmware inventory mismatch: {name}")
        check_firmware_payload(name, data)
        files[name] = data
    actual = {path.relative_to(root).as_posix() for path in root.rglob("*") if path.is_file()}
    if extra := actual - files.keys():
        raise ValueError("Move files outside the release folder before packaging: " + ", ".join(sorted(extra)))
    return {f"firmware/{name}": data for name, data in files.items()}


def standalone_members(root: Path) -> dict[str, bytes]:
    files = {"InkTag-WebUI.html": load_release_file(root, "InkTag-WebUI.html")}
    required = {"creation-font-licenses.txt", "generate-creation-fonts.py", "wenquanyi-bitmap-song-source.tar.gz"}
    assets = {path.name for path in (root / "assets").iterdir()}
    if required - assets or any(name not in required and not OPTIONAL_ASSET.fullmatch(name) for name in assets):
        raise ValueError("Unexpected standalone resources")
    files.update({f"assets/{name}": load_release_file(root, f"assets/{name}") for name in assets})
    checksums = "".join(f"{digest(data)}  {name}\n" for name, data in sorted(files.items()))
    files[HASHES] = checksums.encode("ascii")
    return {f"webui-standalone/{name}": data for name, data in files.items()}


def build(output: Path) -> None:
    if output.exists():
        raise FileExistsError(output)
    firmware = ROOT / "release/firmware"
    if output.is_relative_to(firmware):
        raise ValueError("Put the ZIP outside release/firmware")
    files = firmware_members(firmware)
    metadata = json.loads(files["firmware/manifest.json"])
    version = json.loads((ROOT / "version.json").read_bytes())
    if metadata["appVersion"] != version["version"] or metadata["appVersion"] != version["webuiVersion"]:
        raise ValueError("Firmware and WebUI release versions differ. Build the current firmware inventory first.")
    subprocess.run(["node", "tools/verify-builds.mjs"], cwd=ROOT / "webui", check=True)
    files.update(standalone_members(ROOT / "webui/dist/standalone"))
    with tempfile.NamedTemporaryFile(dir=output.parent, suffix=".tmp", delete=False) as handle:
        temporary = Path(handle.name)
    try:
        with zipfile.ZipFile(temporary, "w", zipfile.ZIP_DEFLATED) as archive:
            for name, data in sorted(files.items()):
                archive.writestr(zipfile.ZipInfo(name), data, compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(temporary) as archive:
            if archive.testzip() is not None or archive.namelist() != sorted(files):
                raise ValueError("Invalid local archive inventory")
            for name, data in files.items():
                if digest(archive.read(name)) != digest(data):
                    raise ValueError(f"Archived file changed: {name}")
        os.rename(temporary, output)
    finally:
        temporary.unlink(missing_ok=True)
    print(f"{len(files)} verified files | SHA256 {digest(output.read_bytes())}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, nargs="?", help="Override the default release/InkTag-EDITION-VERSION.zip path")
    args = parser.parse_args()
    release = ROOT / "release"
    metadata = json.loads((release / "firmware/manifest.json").read_bytes())
    version, edition = metadata["appVersion"], metadata["edition"]
    if edition not in {"BASIC", "PRO"} or not re.fullmatch(r"\d+\.\d+\.\d+(?:\.\d+)?", version):
        raise ValueError("Invalid release version or edition")
    build((args.output or release / f"InkTag-{edition}-{version}.zip").resolve())


if __name__ == "__main__":
    main()
