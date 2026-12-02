# gr551x_zkel BASIC

[简体中文](README.md) · [OTA](ota/) · [Full firmware](full/)

Use OTA for wireless updates. Back up your data before using Full for first installation or wired recovery.

## Flash the device

1. Install Goodix GProgrammer 2.0.3.0 and SEGGER J-Link 7.88j on Windows. Connect SWDIO, SWCLK, GND and VTref.
2. Open [flash.bat](tools/flash.bat), choose the board and review the data being cleared. Confirm to start detection.
3. Press RESET or power-cycle when detection starts. Press Esc to cancel the wait. The tool locates GProgrammer automatically, or you can pass `-ConsoleExe`. Choose a probe by number if several are connected, or pass `-Snr`.

## Board presets

Match the PCB marking and the actual screen. Choose the preset below.

| Board preset | Converted image |
| --- | --- |
| [ZK_EL_GR42V_V1.2](tools/configs/ZK_EL_GR42V_V1.2.toml) | [Files](flash-images/ZK_EL_GR42V_V1.2/) |
| [ZK_EL_GR42V_V1.2_w_NFC-SSD1683](tools/configs/ZK_EL_GR42V_V1.2_w_NFC-SSD1683.toml) | [Files](flash-images/ZK_EL_GR42V_V1.2_w_NFC-SSD1683/) |
| [ZK_EL_GR42V_V1.2_w_NFC](tools/configs/ZK_EL_GR42V_V1.2_w_NFC.toml) | [Files](flash-images/ZK_EL_GR42V_V1.2_w_NFC/) |
| [zkc42vm_eailier_version](tools/configs/zkc42vm_eailier_version.toml) | [Files](flash-images/zkc42vm_eailier_version/) |

From this directory, use the example below with the matching preset. Add `-DryRun` to check the package and preset offline.

```powershell
.\tools\flash.bat -Firmware ".\full\InkTag-BASIC-0.2.2.3-gr551x_zkel-full.zip" -Config ".\tools\configs\ZK_EL_GR42V_V1.2.toml"
```

## Data and verification

Full preserves valid same-device addresses and readable factory data where available. It resets settings, passwords, Find and image indices. The separate GR5513 SPI image Flash is retained. The tool resets after programming and byte-for-byte readback pass. The tool shows the log and result paths. Check the result before attempting another write.

## Converted images

Open [flash-bin.bat](tools/flash-bin.bat) to select a converted BIN, or use [generate-bin.bat](tools/generate-bin.bat) to generate one from the Full ZIP offline. The default output is a folder named after the preset in your launch directory. Use `-Output` to choose another location. Keep `flash-map.json`, the preset and original Full ZIP with the image. Fonts are part of the MCU BIN. For manual programming, use the address and capacity in that image’s map.
