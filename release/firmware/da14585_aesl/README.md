# da14585_aesl 基础版

[English](README.en.md) · [OTA](ota/) · [完整固件](full/)

无线更新用 OTA。首次安装或有线恢复用 Full，刷机前请备份需要保留的资料。

## 开始烧录

1. 在 Windows 安装 Python 3.12+ 和 SEGGER J-Link 7.88j。连接 SWDIO、SWCLK 和 GND，并给板子供电。[SRAM helper](tools/DA14585-SRAM-HELPER-NOTICE.md)随工具附带。
2. 双击 [flash-zh.bat](tools/flash-zh.bat)，选择板型并核对数据清除范围，再确认探测。
3. 确认后工具会等待探针和设备。多只探针时按编号选择，可按 Ctrl+C 取消等待。无人值守调用需补充 `-Yes -Serial <探针序列号>`，可加 `-Json` 获取机器可读结果。

## 板型配置

按主板丝印和实际屏幕选择配置。需要调整时，复制对应 TOML，填写实际屏幕的扫描宽高、颜色、可视区和方向，再用 `-DryRun` 检查。控制器和配方应与所选板型一致，扫描宽度须为 8 的倍数。

- [asel29](tools/configs/asel29.toml)
- [asel42-ssd1683](tools/configs/asel42-ssd1683.toml)
- [asel42](tools/configs/asel42.toml)

在本目录运行下面的示例，并替换为对应板型的配置。命令末尾加 `-DryRun` 可离线检查固件和配置。

```powershell
.\tools\flash-zh.bat -Firmware ".\full\InkTag-BASIC-0.2.3.4-da14585_aesl-full.bin" -Config ".\tools\configs\asel29.toml"
```

## 数据与验证

使用配套 DAV1 Full BIN。它会清除普通设置、时间、旧图片和用户记录，保留原厂区、OTP 和前 256 KiB 以外的 Flash。工具先读取原厂区和 OTP 核对身份，写后独立比对完整 256 KiB。工具会显示本次日志和结果路径。报错后请先检查结果，再决定是否重试。
