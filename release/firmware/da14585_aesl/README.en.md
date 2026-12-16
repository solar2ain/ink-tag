# da14585_aesl BASIC

[简体中文](README.md) · [OTA](ota/) · [Full firmware](full/)

Use OTA for wireless updates. Back up your data before using Full for first installation or wired recovery.

## Flash the device

1. Install Python 3.12 or later and SEGGER J-Link 7.88j on Windows. Connect SWDIO, SWCLK and GND, then power the board. The [SRAM helper](tools/DA14585-SRAM-HELPER-NOTICE.md) is included.
2. Open [flash.bat](tools/flash.bat), choose the board and review the data being cleared. Confirm to start detection.
3. After confirmation the tool waits for the probe and device. Select a probe by number if several are connected. Press Ctrl+C to cancel. Unattended writes require `-Yes -Serial <probe serial>`. Add `-Json` for a machine-readable result.

## Board presets

Choose the preset that matches the PCB marking and the actual screen. To adjust it, copy the TOML, enter the screen's scan dimensions, color, visible area and orientation, then check it with `-DryRun`. Use the controller and recipe for that board. Scan width must be a multiple of 8.

- [asel29](tools/configs/asel29.toml)
- [asel42-ssd1683](tools/configs/asel42-ssd1683.toml)
- [asel42](tools/configs/asel42.toml)

From this directory, use the example below with the matching preset. Add `-DryRun` to check the package and preset offline.

```powershell
.\tools\flash.bat -Firmware ".\full\InkTag-BASIC-0.2.3.4-da14585_aesl-full.bin" -Config ".\tools\configs\asel29.toml"
```

## Data and verification

Use the matching DAV1 Full BIN. It clears ordinary settings, time, old images and user records, while preserving the factory area, OTP and Flash beyond the first 256 KiB. The tool checks the factory area and OTP before writing, then independently verifies the entire 256 KiB window. The tool shows the log and result paths. Check the result before attempting another write.
