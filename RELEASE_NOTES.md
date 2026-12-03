# InkTag 0.2.2.3

## 新增功能

- WebUI 的图片页支持直接粘贴剪贴板图片。蓝牙和 NFC 传图均显示实际发送的数据量和速度。
- 优化手机图片页的排版和预览。调整图片、抖动和颜色时更容易看到效果，暖色模式对三色、四色屏分别处理。

## 修复与改进

- 提升部分设备的蓝牙传图和图槽保存速度，WebUI 的传图进度显示也更流畅。兼容设备使用 0.2.2.3 固件时，桌面 WebUI 支持两包待确认的蓝牙传图，压缩图片也可加速。正式版的手机网页逐包发送。蓝牙和 NFC 的数据量统一以 KB 显示。设备连接后，WebUI 会等屏幕设置读完再开放传图。
- 优化图库的保存、删除和清空操作，包括兼容设备通过 NFC 保存图片。低压保护继续生效。
- 本地 WebUI 在系统支持时会显示蓝牙连接参数，方便排查连接问题。
- TLSR8359 可用更多空闲引脚配置屏幕和指示灯，WebUI 设置会显示引脚名称。修正 Nebular 420R 三色 SSD1683 屏在开机后等待首次刷新时的休眠流程。
- 修复 DA14585 无线固件更新可能在最后一步失败的问题。

## Windows 烧录工具

- 改进 `flash.bat` 向导，可按编号选择串口或 J-Link 探针。烧录和回读进度更清楚，失败时可查看日志。
- 对于提供 BIN 或 HEX 的板型，可直接选取固件文件，生成时也可使用默认保存位置和文件名。
- 修复部分脚本找不到固件、找不到厂商工具或无法启动的问题。OM6626 所需的 J-Link 设备文件随包提供。各板型的烧录说明集中在对应固件目录的 README。

## English

### Features

- Paste clipboard images directly into the WebUI Image page. Bluetooth and NFC transfers show the actual amount of data sent and the transfer rate.
- The mobile Image page keeps the preview easier to see while adjusting the image, dithering and colors. Warm color processing adapts to three- and four-color displays.

### Fixes and improvements

- Speeds up Bluetooth image transfers and gallery saves on supported devices, with smoother progress in the WebUI. On compatible devices with firmware 0.2.2.3, the desktop WebUI keeps up to two Bluetooth packets in flight, including for compressed images. The stable mobile WebUI sends one packet at a time. Bluetooth and NFC show the amount transferred in KB. After connecting, the WebUI waits for the screen settings before enabling image transfers.
- Improves saving, deleting and clearing images in the device gallery, including saving over NFC on supported devices. Low-voltage protection remains active.
- The local WebUI shows Bluetooth connection details when the system provides them, making connection issues easier to troubleshoot.
- TLSR8359 supports more available pins for the display and status LED, and the WebUI shows pin names in settings. Fixes the startup sleep sequence before the first refresh on the Nebular 420R with a three-color SSD1683 screen.
- Fixes a DA14585 issue that could cause wireless firmware updates to fail at the final step.

### Windows flashing tools

- The updated `flash.bat` wizard lets you select a serial port or J-Link probe by number. Writing and verification progress are easier to follow, and a log is available if flashing fails.
- On boards with BIN or HEX support, choose a firmware file directly or generate one using the default output path and name.
- Fixes scripts that could fail to find firmware, locate vendor tools or start flashing. The OM6626 package includes the J-Link device files it needs. Flashing instructions are in the README for each board's firmware.
