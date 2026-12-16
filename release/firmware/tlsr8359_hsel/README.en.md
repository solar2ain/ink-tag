# tlsr8359_hsel BASIC

[简体中文](README.md) · [OTA](ota/) · [Full firmware](full/)

Use OTA for wireless updates. Back up your data before using Full for first installation or wired recovery.

## Flash the device

1. On Windows, install Python 3.11 or later and the CH340 driver. Connect SWS and ground. Run [setup.bat](tools/setup.bat) once.
2. Open [flash.bat](tools/flash.bat), choose the board and review the data being cleared. Confirm to start detection.
3. Select the serial port by number and power-cycle the tag when prompted. Press Ctrl+C to cancel the wait. [Probe](tools/probe.bat) and [Backup](tools/backup.bat) are also available.

## Board presets

Match the PCB marking and the actual screen. Choose the preset below.

| Board preset | Converted image |
| --- | --- |
| [HS_EL5101_5M_60_04](tools/configs/HS_EL5101_5M_60_04.toml) | [Files](flash-images/HS_EL5101_5M_60_04/) |
| [HS_EL5101_5M_66_05](tools/configs/HS_EL5101_5M_66_05.toml) | [Files](flash-images/HS_EL5101_5M_66_05/) |
| [HS_EL5102_1M_67_33](tools/configs/HS_EL5102_1M_67_33.toml) | [Files](flash-images/HS_EL5102_1M_67_33/) |
| [HSEL3_02_66M_36](tools/configs/HSEL3_02_66M_36.toml) | [Files](flash-images/HSEL3_02_66M_36/) |
| [HSEL3_02_60M_33](tools/configs/HSEL3_02_60M_33.toml) | [Files](flash-images/HSEL3_02_60M_33/) |
| [HSEL3_07_50M_10](tools/configs/POLARIS_PRO_750Q_N.toml) | [Image and address map](flash-images/POLARIS_PRO_750Q_N/) |
| [HSEL4Q_01_54M_31](tools/configs/HSEL4Q_01_54M_31.toml) | [Files](flash-images/HSEL4Q_01_54M_31/) |
| [HSEL4Q_02_13M_30](tools/configs/HSEL4Q_02_13M_30.toml) | [Files](flash-images/HSEL4Q_02_13M_30/) |
| [HSEL4Q_04_20M_33-JD79668](tools/configs/HSEL4Q_04_20M_33-JD79668.toml) | [Files](flash-images/HSEL4Q_04_20M_33-JD79668/) |
| [HSEL4Q_04_20M_33-SSD1683](tools/configs/HSEL4Q_04_20M_33-SSD1683.toml) | [Files](flash-images/HSEL4Q_04_20M_33-SSD1683/) |
| [HSEL5_01_54M_00](tools/configs/HSEL5_01_54M_00.toml) | [Files](flash-images/HSEL5_01_54M_00/) |
| [HSEL5_01_54M_02](tools/configs/HSEL5_01_54M_02.toml) | [Files](flash-images/HSEL5_01_54M_02/) |
| [HSEL5Q_01_54M_00](tools/configs/HSEL5Q_01_54M_00.toml) | [Files](flash-images/HSEL5Q_01_54M_00/) |

The 7.5-inch four-colour PCB `HSEL3_07_50M_10` uses the `POLARIS_PRO_750Q_N` configuration.

From this directory, use the example below with the matching preset. Replace `COM13` with your actual serial port. Add `-DryRun` to check the package and preset offline.

```powershell
.\tools\flash.bat -Firmware ".\full\InkTag-BASIC-0.2.3.4-tlsr8359_hsel-full.zip" -Config ".\tools\configs\HS_EL5101_5M_60_04.toml" -Port COM13
```

## Data and verification

Back up user data before using Full. The tool attempts to preserve a usable same-device address and factory calibration. After writing, choose whether to read back the entire Flash. Choose `y` for the first flash. Full still checks Recovery and Settings pages. The tool shows the log and result paths. Check the result before attempting another write.

## Converted images

Open [flash-bin.bat](tools/flash-bin.bat) and select the matching BIN, or use [generate-bin.bat](tools/generate-bin.bat) to create one offline. By default, output uses the preset name in the launch directory. Keep the BIN and companion JSON together. The 512 KiB main-Flash image starts at `0x00000000`.
