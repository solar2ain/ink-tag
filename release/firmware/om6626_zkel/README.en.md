# om6626_zkel BASIC

[简体中文](README.md) · [OTA](ota/) · [Full firmware](full/)

Use OTA for wireless updates. Back up your data before using Full for first installation or wired recovery.

## Flash the device

1. Install SEGGER J-Link 7.88j on Windows and connect SWDIO, SWCLK, GND and VTref. The [OM6626 device pack](tools/internal/device-pack/SOURCE.md) is included.
2. Open [flash.bat](tools/flash.bat), choose the board and review the data being cleared. Confirm to start detection.
3. Power-cycle when continuous SWD capture is ready. If factory firmware still cannot be detected, hold GPIO4/BOOT at GND while powering on and release it once ROM ISP is detected. Press Esc to cancel the wait. [Probe](tools/probe.bat) and [Backup](tools/backup.bat) are also available.

## Board presets

Match the PCB marking and the actual screen. Choose the preset below.

- [ZK_EL_OM21BA_V1.1](tools/configs/ZK_EL_OM21BA_V1.1.toml)
- [ZK_EL_OM42BA_V1.0](tools/configs/ZK_EL_OM42BA_V1.0.toml)
- [ZK_EL_OM6626_2.13_V1.1](tools/configs/ZK_EL_OM6626_2.13_V1.1.toml)

From this directory, use the example below with the matching preset. Add `-DryRun` to check the package and preset offline.

```powershell
.\tools\flash.bat -Firmware ".\full\InkTag-BASIC-0.2.2.3-om6626_zkel-full.zip" -Config ".\tools\configs\ZK_EL_OM21BA_V1.1.toml"
```

## Data and verification

Full clears ordinary settings, passwords, Find, internal images, user fonts and health records in main Flash. It preserves the factory boot area, runtime MBR, ZK CONF and separate external SPI Flash. The vendor loader updates boot CRC metadata. Power-cycle after independent readback passes. The tool shows the log and result paths. Check the result before attempting another write.

<details>
<summary>Main-Flash addresses</summary>

| Region | Physical | XIP | Physical end (exclusive) |
| --- | --- | --- | --- |
| Common Recovery | `0x04000` | `0x404000` | `0x2A000` |
| App | `0x2A000` | `0x42A000` | `0x78000` |
| User fonts | `0x78000` | `0x478000` | `0x80000` |
| Journal, internal images and settings | `0x82000` | `0x482000` | `0xFF000` |
| Factory boot/CPFT | `0x00000` | `0x400000` | `0x04000` |
| Runtime MBR | `0x80000` | `0x480000` | `0x82000` |
| ZK CONF | `0xFF000` | `0x4FF000` | `0x100000` |

</details>
