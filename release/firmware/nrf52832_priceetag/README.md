# nrf52832_priceetag 基础版

[English](README.en.md) · [OTA](ota/) · [完整固件](full/)

无线更新用 OTA。首次安装或有线恢复用 Full，刷机前请备份需要保留的资料。

## 开始烧录

1. 在 Windows 安装 SEGGER J-Link 7.88j，连接 SWD。离线生成 HEX 无需探针。
2. 双击 [flash-zh.bat](tools/flash-zh.bat)，选择板型并核对数据清除范围，再确认探测。
3. 确认后工具会检测探针和目标设备。连接多只探针时选择准确的编号，或使用 `-JLinkSerial`。

## 板型配置

按主板丝印和实际屏幕选择配置。

| 板型配置 | 预转换镜像 |
| --- | --- |
| [PriceEtag_V1.7](tools/configs/PriceEtag_V1.7.toml) | [镜像与地址表](flash-images/PriceEtag_V1.7/) |

在本目录运行下面的示例，并替换为对应板型的配置。命令末尾加 `-DryRun` 可离线检查固件和配置。

```powershell
.\tools\flash-zh.bat -Firmware ".\full\InkTag-BASIC-0.2.2.1-nrf52832_priceetag-full.zip" -Config ".\tools\configs\PriceEtag_V1.7.toml"
```

## 数据与验证

普通 Full 尝试保留同一设备的有效出厂资料和地址，重置普通设置、密码、Find、图片、字体和健康记录。写入、独立回读和诊断清理通过后才复位。工具会显示本次日志和结果路径。报错后请先检查结果，再决定是否重试。

## 预转换镜像

[flash-hex.bat](tools/flash-hex.bat) 可打开文件选择器读取 HEX，需保留配套配置、地址表、校验清单和原 Full ZIP。[generate-hex.bat](tools/generate-hex.bat) 默认在启动目录创建与配置同名的文件夹。HEX 覆盖从 `0x00000000` 开始的 512 KiB 内部 Flash，单独初始化会清除旧用户资料及激活记录。
