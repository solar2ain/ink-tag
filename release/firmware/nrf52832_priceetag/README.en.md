# nrf52832_priceetag BASIC

[简体中文](README.md) · [OTA](ota/) · [Full firmware](full/)

Use OTA for wireless updates. Back up your data before using Full for first installation or wired recovery.

## Flash the device

1. Install SEGGER J-Link 7.88j on Windows and connect SWD. Offline HEX generation requires no probe.
2. Open [flash.bat](tools/flash.bat), choose the board and review the data being cleared. Confirm to start detection.
3. After confirmation, the tool detects the probe and target. If several probes are attached, select the correct number or pass `-JLinkSerial`.

## Board presets

Match the PCB marking and the actual screen. Choose the preset below.

| Board preset | Converted image |
| --- | --- |
| [PriceEtag_V1.7](tools/configs/PriceEtag_V1.7.toml) | [Files](flash-images/PriceEtag_V1.7/) |

From this directory, use the example below with the matching preset. Add `-DryRun` to check the package and preset offline.

```powershell
.\tools\flash.bat -Firmware ".\full\InkTag-BASIC-0.2.2.1-nrf52832_priceetag-full.zip" -Config ".\tools\configs\PriceEtag_V1.7.toml"
```

## Data and verification

Normal Full attempts to preserve valid same-device factory data and addresses. It resets settings, passwords, Find, images, fonts and health records. The tool resets after programming, independent readback and diagnostic cleanup pass. The tool shows the log and result paths. Check the result before attempting another write.

## Converted images

Use the [flash-hex.bat](tools/flash-hex.bat) file picker and keep the matching preset, address map, checksum manifest and original Full ZIP. [generate-hex.bat](tools/generate-hex.bat) defaults to a folder named after the preset in the launch directory. HEX covers 512 KiB of internal Flash from `0x00000000`. Clean initialization clears user data and old activation records.
