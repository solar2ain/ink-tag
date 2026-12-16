# tlsr8359_hsel 基础版

[English](README.en.md) · [OTA](ota/) · [完整固件](full/)

无线更新用 OTA。首次安装或有线恢复用 Full，刷机前请备份需要保留的资料。

## 开始烧录

1. 在 Windows 安装 Python 3.11+ 和 CH340 驱动，接好 SWS 和共地，首次运行 [setup.bat](tools/setup.bat)。
2. 双击 [flash-zh.bat](tools/flash-zh.bat)，选择板型并核对数据清除范围，再确认探测。
3. 选择对应的串口编号，按提示给标签重新上电。按 Ctrl+C 可取消等待。可单独[探测](tools/probe.bat)或[备份](tools/backup.bat)。

## 板型配置

按主板丝印和实际屏幕选择配置。

| 板型配置 | 预转换镜像 |
| --- | --- |
| [HS_EL5101_5M_60_04](tools/configs/HS_EL5101_5M_60_04.toml) | [镜像与地址表](flash-images/HS_EL5101_5M_60_04/) |
| [HS_EL5101_5M_66_05](tools/configs/HS_EL5101_5M_66_05.toml) | [镜像与地址表](flash-images/HS_EL5101_5M_66_05/) |
| [HS_EL5102_1M_67_33](tools/configs/HS_EL5102_1M_67_33.toml) | [镜像与地址表](flash-images/HS_EL5102_1M_67_33/) |
| [HSEL3_02_66M_36](tools/configs/HSEL3_02_66M_36.toml) | [镜像与地址表](flash-images/HSEL3_02_66M_36/) |
| [HSEL3_02_60M_33](tools/configs/HSEL3_02_60M_33.toml) | [镜像与地址表](flash-images/HSEL3_02_60M_33/) |
| [HSEL3_07_50M_10](tools/configs/POLARIS_PRO_750Q_N.toml) | [镜像与地址表](flash-images/POLARIS_PRO_750Q_N/) |
| [HSEL4Q_01_54M_31](tools/configs/HSEL4Q_01_54M_31.toml) | [镜像与地址表](flash-images/HSEL4Q_01_54M_31/) |
| [HSEL4Q_02_13M_30](tools/configs/HSEL4Q_02_13M_30.toml) | [镜像与地址表](flash-images/HSEL4Q_02_13M_30/) |
| [HSEL4Q_04_20M_33-JD79668](tools/configs/HSEL4Q_04_20M_33-JD79668.toml) | [镜像与地址表](flash-images/HSEL4Q_04_20M_33-JD79668/) |
| [HSEL4Q_04_20M_33-SSD1683](tools/configs/HSEL4Q_04_20M_33-SSD1683.toml) | [镜像与地址表](flash-images/HSEL4Q_04_20M_33-SSD1683/) |
| [HSEL5_01_54M_00](tools/configs/HSEL5_01_54M_00.toml) | [镜像与地址表](flash-images/HSEL5_01_54M_00/) |
| [HSEL5_01_54M_02](tools/configs/HSEL5_01_54M_02.toml) | [镜像与地址表](flash-images/HSEL5_01_54M_02/) |
| [HSEL5Q_01_54M_00](tools/configs/HSEL5Q_01_54M_00.toml) | [镜像与地址表](flash-images/HSEL5Q_01_54M_00/) |

7.5 寸四色板型 `HSEL3_07_50M_10` 继续使用 `POLARIS_PRO_750Q_N` 配置。

在本目录运行下面的示例，并替换为对应板型的配置。 TLSR 示例中的 `COM13` 请换成实际串口。命令末尾加 `-DryRun` 可离线检查固件和配置。

```powershell
.\tools\flash-zh.bat -Firmware ".\full\InkTag-BASIC-0.2.3.4-tlsr8359_hsel-full.zip" -Config ".\tools\configs\HS_EL5101_5M_60_04.toml" -Port COM13
```

## 数据与验证

完整烧录前请备份用户资料。工具会尝试保留同一设备可用的地址和出厂校准。写完后可按提示选择整片回读，首次烧录建议输入 `y`。Full 的 Recovery 和设置页校验仍会执行。工具会显示本次日志和结果路径。报错后请先检查结果，再决定是否重试。

## 预转换镜像

使用 [flash-bin-zh.bat](tools/flash-bin-zh.bat) 选择配套 BIN，或用 [generate-bin.bat](tools/generate-bin.bat) 离线生成。默认在启动目录按板型配置名保存，BIN 和配套 JSON 一起保留。地址表中 512 KiB 主 Flash 镜像从 `0x00000000` 开始。
