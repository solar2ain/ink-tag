# 更新说明 / Changelog

## 0.2.3.4

### 中文

- 屏幕设置可分别调整控制器原始分辨率、可视区域及 X/Y 偏移，方便适配不同屏幕和换屏后的显示边缘。
- 增加华为 3.98 寸四色 A1.1 的 600 行适配配置。
- 修正华为 3.98 寸四色 A1.1 的升压启动参数，改善照片和细网点中的红色表现。已在 OM6626 BASIC 上实屏验证。
- 创作模板预览加载更快。手机编辑区更宽敞，支持在画板内编辑多行文字、调整行距和批量选择控件。
- WebUI 可分别设置蓝牙直传与写图槽的确认间隔，图片页和创作页共用偏好；传输重试成功后清除上一次错误。
- 调整 WebUI 的低电量提示颜色。修复 OM6626 基础版待机电流偏高的问题，并同步有线烧录工具的屏参校验。
- 修复 OM6626 进入恢复模式时，设备可能在回复升级请求前就重启的问题。
- 改进创作页整表选择、文字行距和清单的红色显示。
- 创作画板支持横竖版选择和切换，改进橡皮擦和手机端图层列表。
- 总览常用模板离线默认使用 400 × 300。图片和创作页支持彩色 Emoji，按墨水屏色板抖动；改进手机工具栏和文字编辑，减少后台校时轮询，兼容设备的手机传图默认最多两包待确认。

- 修复部分汉朔 TLSR8359 设备冷启动无广播、无刷屏的问题，并为 PolarisPro-260Q-N（`HSEL3_02_60M_33`）提供烧录配置。
- 增加汉朔 PolarisPro-750Q-N（`HSEL3_07_50M_10`）的 7.5 寸四色试用配置。群友已验证早期 BASIC 的首启和四色传图，当前候选通过离线校验。

### English

- Set the controller resolution, visible area and X/Y offsets separately to fit more panels and align the edges after a panel swap.
- Adds a 600-row profile for the Huawei 3.98-inch four-colour A1.1.
- Corrects the booster start-up settings for the Huawei 3.98-inch four-colour A1.1 panel, improving reds in photos and fine patterns. Verified on OM6626 BASIC hardware.
- Creation template previews load faster. The mobile editor makes more room for the canvas and supports inline multiline text, adjustable line spacing and multi-select.
- Set separate confirmation preferences for direct Bluetooth transfers and gallery writes in both the Image and Creation pages. A successful retry clears the previous transfer error.
- Updates the WebUI low-battery indicator, fixes high standby current on OM6626 BASIC, and aligns wired flashing tools with the new screen settings.
- Fixes OM6626 rebooting before it could acknowledge a request to enter Recovery.
- Improves whole-table selection, text line spacing and red ink in Creation checklists.
- Creation supports landscape and portrait canvases and improves the eraser and the mobile layers list.
- Dashboard templates default to 400 × 300 while offline. Image captions and Creation render colour emoji and dither them for the display palette. Improves the mobile toolbar and text editing, reduces background clock polling and enables up to two pending image packets by default on compatible mobile links.

- Fixes a cold-start hang on affected Hanshow TLSR8359 devices and adds a flashing preset for the PolarisPro-260Q-N (`HSEL3_02_60M_33`).
- Adds an experimental configuration for the 7.5-inch four-colour Hanshow PolarisPro-750Q-N (`HSEL3_07_50M_10`). A contributor verified first boot and four-colour transfers on an earlier BASIC build. The current candidate passed offline checks.

[本期发布说明 / Release notes](RELEASE_NOTES.md)

## 0.2.2.3

### 中文

- WebUI 支持粘贴图片，显示蓝牙和 NFC 实际传图数据量与速度，并改进手机图片页的预览、操作和暖色模式。
- 提升部分设备的蓝牙传图和图槽保存速度。WebUI 的传图进度更流畅，设备连接后会等屏幕设置读完再开放传图，本地服务在支持时可显示蓝牙连接参数。
- 优化图库保存、删除和清空，包括兼容设备通过 NFC 保存图片。保留低压保护。
- TLSR8359 支持配置更多空闲引脚，WebUI 显示引脚名称。修正 Nebular 420R 三色 SSD1683 屏开机后的休眠流程。
- 修复 DA14585 无线固件更新可能在最后一步失败的问题。
- **改进 Windows 烧录工具。** 支持按编号选串口或 J-Link 探针，改进烧录、回读进度和日志，修复部分脚本找不到固件或无法启动的问题，并统一各板型的烧录说明。

### English

- WebUI supports pasting images, reports actual Bluetooth and NFC transfer sizes and speeds, and improves mobile previews, controls and warm color rendering.
- Speeds up Bluetooth image transfers and gallery saves on supported devices. The WebUI shows smoother progress and waits for screen settings after connecting. The local server shows Bluetooth connection details when available.
- Improves saving, deleting and clearing images in the device gallery, including NFC saves on supported devices. Low-voltage protection remains active.
- TLSR8359 supports more available pins, and the WebUI displays pin names. Fixes the startup sleep sequence on the Nebular 420R with a three-color SSD1683 screen.
- Fixes a DA14585 issue that could cause wireless firmware updates to fail at the final step.
- **Improves Windows flashing tools.** Adds numbered serial port and J-Link probe selection, improves write and verification progress and logs, fixes scripts that could fail to find firmware or start flashing, and standardizes board instructions.

[0.2.2.3 发布说明 / Release notes](https://github.com/solar2ain/ink-tag/releases/tag/v0.2.2.3-20261201.1)

## 0.2.2.1

### 新增 / Features

- WebUI 新增网页 NFC 和图片暖色模式，NFC 日历和时钟同步时间及本地时区。静态版和独立版支持 Find 加密备份离线导出。
- WebUI adds browser NFC and warm image colors. The NFC calendar and clock presets sync the time and local time zone. The static and standalone builds support offline export of encrypted Find backups.

### 修复与改进 / Fixes and improvements

- 改进手机端传图和图片裁剪，修复图片可完全拖出画板的问题。
- Improves image transfer and cropping on phones and fixes images being dragged entirely off the canvas.
- 改进 WebUI 的 Recovery 回连和 OTA 衔接，CLI 可校验 TLSR 四段固件版本。WebUI 和固件支持更多标准 SSD1680 尺寸，包括 152 × 296。
- Improves Recovery reconnection and OTA handoff in WebUI. The CLI verifies four-part TLSR firmware versions. WebUI and firmware support more standard SSD1680 sizes, including 152 × 296.
- 统一了固件文件名及发布目录。
- Standardized firmware filenames and release directories.

[0.2.2.1 发布说明 / Release notes](https://github.com/solar2ain/ink-tag/releases/tag/v0.2.2.1-20261127.1)

## 0.2.2

- 各平台固件的 BASIC 部分源码开源。新增创作点阵字体和图片亮度调节，改进设备更新流程。高级版新增 NFC 传图与蓝牙广播延时关闭功能。
- The BASIC firmware source is now open source for all supported platforms. This release adds bitmap fonts for creation and image brightness adjustment, and improves device updates. PRO adds NFC image transfer and delayed shutoff for ordinary Bluetooth advertising.
- [0.2.2 发布说明 / Release notes](https://github.com/solar2ain/ink-tag/releases/tag/v0.2.2-20261124.8)

## 0.2.1

- 高级版新增部分 4.2 寸三色屏的时钟局刷，支持 SSD1683、SSD1619／SSD1619A 和 UC8276，适用于兼容的 GR5513／GR5515、TLSR8359 和 nRF52832 主板。改进 Find 标签与轨迹管理，更新节气日期，修复日历排版、OTA 重连和本地客户端安装启动问题。
- PRO adds clock partial refresh on selected 4.2-inch three-color SSD1683, SSD1619/SSD1619A, and UC8276 panels on compatible GR5513/GR5515, TLSR8359, and nRF52832 boards. This release improves Find tag and track management, updates solar-term dates, and fixes calendar layout, OTA reconnection, and local client setup and startup.
- [0.2.1 发布说明 / Release notes](https://github.com/solar2ain/ink-tag/releases/tag/v0.2.1-20261107.1)

## 0.2.0

- 首版发布。
- Initial release.
