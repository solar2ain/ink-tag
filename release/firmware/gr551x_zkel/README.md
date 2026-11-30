# gr551x_zkel 基础版

[English](README.en.md) · [OTA](ota/) · [完整固件](full/)

无线更新用 OTA。首次安装或有线恢复用 Full，刷机前请备份需要保留的资料。

## 开始烧录

1. 安装 Windows 版 Goodix GProgrammer 2.0.3.0 和 SEGGER J-Link 7.88j。连接 SWDIO、SWCLK、GND 和 VTref。
2. 双击 [flash-zh.bat](tools/flash-zh.bat)，选择板型并核对数据清除范围，再确认探测。
3. 等待探测时按 RESET，或断电再上电。按 Esc 可取消等待。工具会自动查找 GProgrammer，也可通过 `-ConsoleExe` 指定路径。多只探针可按编号选择，或使用 `-Snr`。

## 板型配置

按主板丝印和实际屏幕选择配置。

| 板型配置 | 预转换镜像 |
| --- | --- |
| [ZK_EL_GR42V_V1.2](tools/configs/ZK_EL_GR42V_V1.2.toml) | [镜像与地址表](flash-images/ZK_EL_GR42V_V1.2/) |
| [ZK_EL_GR42V_V1.2_w_NFC-SSD1683](tools/configs/ZK_EL_GR42V_V1.2_w_NFC-SSD1683.toml) | [镜像与地址表](flash-images/ZK_EL_GR42V_V1.2_w_NFC-SSD1683/) |
| [ZK_EL_GR42V_V1.2_w_NFC](tools/configs/ZK_EL_GR42V_V1.2_w_NFC.toml) | [镜像与地址表](flash-images/ZK_EL_GR42V_V1.2_w_NFC/) |
| [zkc42vm_eailier_version](tools/configs/zkc42vm_eailier_version.toml) | [镜像与地址表](flash-images/zkc42vm_eailier_version/) |

在本目录运行下面的示例，并替换为对应板型的配置。命令末尾加 `-DryRun` 可离线检查固件和配置。

```powershell
.\tools\flash-zh.bat -Firmware ".\full\InkTag-BASIC-0.2.2.1-gr551x_zkel-full.zip" -Config ".\tools\configs\ZK_EL_GR42V_V1.2.toml"
```

## 数据与验证

普通 Full 烧录会尽量保留同一设备的有效地址和可读出厂资料，重置用户设置、密码、Find 和图片索引。GR5513 的独立 SPI 图片 Flash 保留。写入和逐字节回读通过后才复位。工具会显示本次日志和结果路径。报错后请先检查结果，再决定是否重试。

## 预转换镜像

使用 [flash-bin-zh.bat](tools/flash-bin-zh.bat) 选择预转换 BIN，或用 [generate-bin.bat](tools/generate-bin.bat) 从 Full ZIP 离线生成。默认在启动目录创建与配置同名的文件夹，`-Output` 可指定其他位置。保留 `flash-map.json`、配置和对应的原 Full ZIP。字体已包含在 MCU BIN 中。手工烧录时按该物料的地址表选择写入地址和容量。
