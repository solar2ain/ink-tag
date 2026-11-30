# om6626_zkel 基础版

[English](README.en.md) · [OTA](ota/) · [完整固件](full/)

无线更新用 OTA。首次安装或有线恢复用 Full，刷机前请备份需要保留的资料。

## 开始烧录

1. 安装 Windows 版 SEGGER J-Link 7.88j，连接 SWDIO、SWCLK、GND 和 VTref。[OM6626 设备包](tools/internal/device-pack/SOURCE.md)随工具附带。
2. 双击 [flash-zh.bat](tools/flash-zh.bat)，选择板型并核对数据清除范围，再确认探测。
3. 看到持续 SWD 探测就绪后断电再上电。如果原厂固件仍探测不到，将 GPIO4／BOOT 接 GND 再上电，检测到 ROM ISP 后松开。等待时按 Esc 取消。可单独[探测](tools/probe.bat)或[备份](tools/backup.bat)。

## 板型配置

按主板丝印和实际屏幕选择配置。

- [ZK_EL_OM21BA_V1.1](tools/configs/ZK_EL_OM21BA_V1.1.toml)
- [ZK_EL_OM42BA_V1.0](tools/configs/ZK_EL_OM42BA_V1.0.toml)
- [ZK_EL_OM6626_2.13_V1.1](tools/configs/ZK_EL_OM6626_2.13_V1.1.toml)

在本目录运行下面的示例，并替换为对应板型的配置。命令末尾加 `-DryRun` 可离线检查固件和配置。

```powershell
.\tools\flash-zh.bat -Firmware ".\full\InkTag-BASIC-0.2.2.1-om6626_zkel-full.zip" -Config ".\tools\configs\ZK_EL_OM21BA_V1.1.toml"
```

## 数据与验证

Full 清除主 Flash 中的普通设置、密码、Find、内部图片、用户字体及健康记录。厂家启动区、运行时 MBR、ZK CONF 和独立外置 SPI Flash 保留；厂家加载器会更新启动 CRC 元数据。独立回读通过后断电再上电。工具会显示本次日志和结果路径。报错后请先检查结果，再决定是否重试。

<details>
<summary>主 Flash 地址</summary>

| 区域 | 物理地址 | XIP 地址 | 结束地址（不含） |
| --- | --- | --- | --- |
| Common Recovery | `0x04000` | `0x404000` | `0x2A000` |
| App | `0x2A000` | `0x42A000` | `0x78000` |
| 用户字库 | `0x78000` | `0x478000` | `0x80000` |
| 日志、内部图片和设置 | `0x82000` | `0x482000` | `0xFF000` |
| 厂家启动区／CPFT | `0x00000` | `0x400000` | `0x04000` |
| 运行时 MBR | `0x80000` | `0x480000` | `0x82000` |
| ZK CONF | `0xFF000` | `0x4FF000` | `0x100000` |

</details>
