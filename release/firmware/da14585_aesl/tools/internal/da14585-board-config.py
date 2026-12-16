#!/usr/bin/env python3
"""Pure DA family/preset preflight. No debugger, BLE or device writes.

Controller bounds, screen geometry and available DA GPIOs are checked before hardware.
Full identity/calibration/range/readback admission is NOT inferred from a
successful DryRun. The existing common pin16 is used for Full defaults.
"""
import argparse
import hashlib
import json
import re
import runpy
from pathlib import Path
import struct
import tomllib
import zlib

FAMILY = "da14585_aesl"
# Existing model aliases, NOT newly established literal PCB silkscreens.
# Numeric values are the stock selector byte at 0x39000 and stay unchanged.
BOARD_MARKINGS = {
    "asel29": {"board_id": 2, "product": "Hema AESL-2.9", "wire_board": "aesl29_da",
               "ic": "SSD1619", "driver": 32, "max_width": 400, "max_height": 300},
    "asel42": {"board_id": 3, "product": "Hema AESL-4.2", "wire_board": "aesl42_da",
               "ic": "UC8176", "driver": 19, "max_width": 800, "max_height": 600},
}
DISPLAY = {"mosi": "P2.0", "clock": "P0.1", "cs": "P2.1", "dc": "P0.7",
           "reset": "P1.0", "busy": "P1.1", "bs": "P2.2", "enable": "P2.3",
           "enable_active_low": False}
SIGNAL_ROLES = ("mosi", "clock", "cs", "dc", "reset", "busy")
SCREEN_COLORS = {"BW": 1, "BWR": 2}
SCREEN_DIMENSIONS = ("width", "height", "visible_x", "visible_y", "visible_width", "visible_height")
_pin_state = runpy.run_path(str(Path(__file__).with_name('da14585-full-state.py')))


def display_pins(gpio):
    """Use actual GPIO ranges and fixed resource conflicts, not a route whitelist."""
    if not isinstance(gpio, dict) or set(gpio) != {"display"}:
        raise ValueError("unsafe/unqualified GPIO routing or optional peripheral")
    display = gpio["display"]
    if not isinstance(display, dict) or set(display) != set(DISPLAY) or \
            display["bs"] != DISPLAY["bs"] or \
            type(display["enable_active_low"]) is not bool or \
            any(not isinstance(display[role], str) for role in (*SIGNAL_ROLES, 'enable')):
        raise ValueError("GPIO fields/enable polarity invalid; screen-signal polarity belongs to the driver; BS rerouting is not supported")
    def parse(pin):
        if pin == 'unused': return 255
        if not re.fullmatch(r'P[0-3]\.[0-9]', pin):
            raise ValueError('GPIO must be a DA port pin such as P0.2')
        return int(pin[1:].replace('.', ''), 16)
    pins = bytes(parse(display[role]) for role in SIGNAL_ROLES)
    enable = 255 if display['enable'] == 'unused' else parse(display['enable'])
    # Exact common pin16; signal polarity stays with the driver/recipe.
    wire = bytes((1, 0, 0x40 if display['enable_active_low'] else 0, 0)) + pins + bytes((enable,)) + b'\xff' * 5
    if not _pin_state['valid_pin_defaults'](wire):
        raise ValueError('nonexistent/occupied/duplicate DA GPIO')
    return wire


def screen_profile(marking, screen):
    board = BOARD_MARKINGS[marking]
    # One existing, separately confirmed panel on the same board and pins.
    # This is not a new board selector or an arbitrary controller override.
    if marking == "asel42" and screen.get("ic") == "SSD1683":
        return {**board, "ic": "SSD1683", "driver": 36, "recipe": 1,
                "max_width": 400, "max_height": 300}
    return {**board, "recipe": 0}


def screen_wire(plan):
    screen = plan["screen"]
    profile = screen_profile(plan["board_marking"], screen)
    transform = (screen['rotation'] // 90 | screen['mirror_x'] << 2 |
                 screen['mirror_y'] << 3 | screen['native_ui_scale'] << 4)
    return struct.pack('<BBBBBHHHHHH', 1, profile['driver'], screen['recipe'],
                       SCREEN_COLORS[screen['color']], transform,
                       *(screen[key] for key in SCREEN_DIMENSIONS))


def screen_record(plan):
    """Existing SP/version1 record, derived from the confirmed configuration."""
    payload = b'SP\x01\x11' + screen_wire(plan) + b'\0' * 3
    return payload + struct.pack('<I', _pin_state['fnv1a'](payload))


def load_config(path, chip):
    if chip != "DA14585":
        raise ValueError("foreign chip; only DA14585 is accepted")
    with Path(path).open("rb") as stream:
        config = tomllib.load(stream)
    if set(config) != {"format_version", "board_marking", "screen", "gpio"} or \
            type(config["format_version"]) is not int or config["format_version"] != 1:
        raise ValueError("unknown/legacy configuration fields or format_version")
    marking = config["board_marking"]
    if not isinstance(marking, str) or marking not in BOARD_MARKINGS:
        raise ValueError("unknown board_marking; no guessed hardware backend")
    screen = config["screen"]
    integers = ("recipe", "rotation", "native_ui_scale", *SCREEN_DIMENSIONS)
    boolean_fields = ("mirror_x", "mirror_y")
    if not isinstance(screen, dict) or set(screen) != {"ic", "color", *integers, *boolean_fields} or \
            any(type(screen[key]) is not int for key in integers) or \
            any(type(screen[key]) is not bool for key in boolean_fields) or \
            any(type(screen[key]) is not str for key in ("ic", "color")):
        raise ValueError("invalid screen configuration fields or types")
    board = screen_profile(marking, screen)
    if screen["ic"] != board["ic"] or screen["recipe"] != board["recipe"]:
        raise ValueError("screen controller/recipe does not match a wired board preset")
    if screen["color"] not in SCREEN_COLORS or screen["rotation"] not in (0, 90, 180, 270) or \
            not 0 <= screen["native_ui_scale"] <= 5:
        raise ValueError("unsupported screen color, rotation or native UI scale")
    width, height, x, y, visible_width, visible_height = (screen[key] for key in SCREEN_DIMENSIONS)
    if not 0 < width <= board["max_width"] or width % 8 or not 0 < height <= board["max_height"] or \
            min(x, y) < 0 or min(visible_width, visible_height) <= 0 or \
            x + visible_width > width or y + visible_height > height:
        raise ValueError("invalid scan dimensions, byte alignment or visible area")
    pin_block = display_pins(config["gpio"])
    return {"chip": chip, "firmware_family": FAMILY, "board_marking": marking,
            "board_id": board["board_id"], "product": board["product"],
            "wire_board": board["wire_board"],
            "marking_status": "existing-model-alias-unverified-silkscreen",
            "screen": screen, "gpio": config["gpio"], "pin_wire_hex": pin_block.hex(),
            "gpio_changes": pin_block != bytes((1,0,0,0,0x20,1,0x21,7,0x10,0x11,0x23,255,255,255,255,255)),
            "configured_writer_qualified": False}


def check_base_family(path, plan):
    if plan.get("firmware_family") != FAMILY or plan.get("board_id") not in (2, 3):
        raise ValueError("foreign firmware family/selector")
    data = Path(path).read_bytes()
    if len(data) != 0x40000 or data[:2] != b"pP" or \
            data[0x38000:0x38002] != b"pR":
        raise ValueError("base firmware family/container mismatch; no hardware tool opened")
    app = data[0x4000:0x1C000]
    size, crc = struct.unpack_from("<II", app, 4)
    preflight = struct.unpack_from("<IIIIII", app, 40)
    if app[:3] != b"pQ\xaa" or not 96 < size <= 95744 or \
            zlib.crc32(app[64:64 + size]) != crc or \
            preflight[0] != 0x31504B49 or preflight[1] + 96 != size or \
            preflight[3:5] != (0x42584144, 0x31564144) or \
            preflight[5] not in (0x314B4144, 0x31554144) or \
            b"da14585_aesl\0" not in app[64:64 + size]:
        raise ValueError("base firmware family preflight mismatch; signature admission remains separate")
    defaults = runpy.run_path(str(Path(__file__).with_name('da14585-full-state.py')))['verify_settings'](data)
    # A common AESL executable consumes the persisted screen/pin records.
    # Valid template defaults are checked as input bytes, not treated as a
    # second source of configuration or a board-specific firmware identity.
    if defaults.get('pinWireHex') is None and plan['gpio_changes']:
        raise ValueError('base firmware has no configured pin default; refusing changed GPIO')
    if defaults['pinDefaultsCapable']:
        _pin_state['require_pin_support'](app, bytes.fromhex(plan['pin_wire_hex']))
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest().upper(),
            "pinDefaultsFromConfig": defaults['pinDefaultsCapable'],
            "screenDefaultsFromConfig": True,
            "note": "family preflight only, not signature/physical identity/calibration/write qualification"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chip", required=True)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--firmware", type=Path)
    args = parser.parse_args()
    try:
        plan = load_config(args.config, args.chip)
        if args.firmware:
            plan["base"] = check_base_family(args.firmware, plan)
        print(json.dumps(plan))
    except (ValueError, OSError, KeyError, TypeError) as error:
        parser.exit(2, str(error) + "\n")


if __name__ == "__main__":
    main()
