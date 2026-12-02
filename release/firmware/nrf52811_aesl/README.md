# nrf52811_aesl 基础版

[English](README.en.md) · [OTA](ota/) · [完整固件](full/)

无线更新用 OTA。首次安装或有线恢复用 Full，刷机前请备份需要保留的资料。

## 开始烧录

1. 在 Windows 安装 SEGGER J-Link 7.88j，连接 SWD。完整烧录同时写入内部 Flash 和外置设置、GUI 资源。
2. 双击 [flash-zh.bat](tools/flash-zh.bat)，选择板型并核对数据清除范围，再确认探测。
3. 确认后工具会等待探针和设备，按 Q 或 Esc 可取消。连接多只探针时按编号选择，或使用 `-Snr`。

## 板型配置

按主板丝印和实际屏幕选择配置。

- [EL022HWRL-A0](tools/configs/EL022HWRL-A0.toml)
- [EL022HWRL](tools/configs/EL022HWRL.toml)

在本目录运行下面的示例，并替换为对应板型的配置。命令末尾加 `-DryRun` 可离线检查固件和配置。

```powershell
.\tools\flash-zh.bat -Firmware ".\full\InkTag-BASIC-0.2.2.3-nrf52811_aesl-full.zip" -Config ".\tools\configs\EL022HWRL-A0.toml"
```

## 数据与验证

Full 重置普通设置并使旧图片槽失效，保留 FICR、UICR 和外置 `0x5000..0x9FFF`。内部 Flash、外置设置、GUI 资源及图片索引独立读回通过后才复位。工具会显示本次日志和结果路径。报错后请先检查结果，再决定是否重试。

## 预转换镜像

[generate-hex.bat](tools/generate-hex.bat) 可离线生成整套材料，[flash-hex.bat](tools/flash-hex.bat) 使用完整材料目录。保留清单、配置和随材料生成的 Full ZIP。`internal.hex`（196608 B）写到内部 Flash 的 `0x00000000`；`settings.hex`（8192 B）和 `gui-assets.hex`（12288 B）分别写到外置 Flash 的 `0x00000000` 和 `0x00002000`。
