# nrf52811_aesl BASIC

[简体中文](README.md) · [OTA](ota/) · [Full firmware](full/)

Use OTA for wireless updates. Back up your data before using Full for first installation or wired recovery.

## Flash the device

1. Install SEGGER J-Link 7.88j on Windows and connect SWD. Full programs the internal Flash along with the external settings and GUI resources.
2. Open [flash.bat](tools/flash.bat), choose the board and review the data being cleared. Confirm to start detection.
3. After confirmation the tool waits for the probe and target. Press Q or Esc to cancel. If several probes are connected, select one by number or pass `-Snr`.

## Board presets

Match the PCB marking and the actual screen. Choose the preset below.

- [EL022HWRL-A0](tools/configs/EL022HWRL-A0.toml)
- [EL022HWRL](tools/configs/EL022HWRL.toml)

From this directory, use the example below with the matching preset. Add `-DryRun` to check the package and preset offline.

```powershell
.\tools\flash.bat -Firmware ".\full\InkTag-BASIC-0.2.2.3-nrf52811_aesl-full.zip" -Config ".\tools\configs\EL022HWRL-A0.toml"
```

## Data and verification

Full resets ordinary settings and invalidates old image slots. It preserves FICR, UICR and external `0x5000..0x9FFF`. The tool resets after independent readback of internal Flash, external settings, GUI resources and image heads passes. The tool shows the log and result paths. Check the result before attempting another write.

## Converted images

Use [generate-hex.bat](tools/generate-hex.bat) to prepare the complete set offline and [flash-hex.bat](tools/flash-hex.bat) to program the material directory. Keep the manifest, preset and Full ZIP included with the materials. Write `internal.hex` (196608 B) to internal `0x00000000`, and `settings.hex` (8192 B) and `gui-assets.hex` (12288 B) to external `0x00000000` and `0x00002000` respectively.
