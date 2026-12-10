# InkTag 0.2.3.4（待发布 / Upcoming）

当前正式版仍是 0.2.2.3。0.2.3.4 的最终附件和实机验证仍在核对。[0.2.2.3 正式发布](https://github.com/solar2ain/ink-tag/releases/tag/v0.2.2.3-20261201.1)

## 屏幕设置

- 可以分别设置屏幕控制器的原始分辨率、可视区域、X/Y 偏移和方向。换屏时先选实际控制器、颜色和驱动方案，再按实屏调整显示范围。
- 可视区偏移适合移动画面、避开遮挡或对齐边缘。改变原始分辨率会改变控制器的写入范围，个别屏幕还会切换刷新流程。优先从原厂参数开始，用清屏或一张带边框的图片确认显示完整。

## WebUI

- 加快创作模板预览和进入编辑页的速度。手机上给画板留出更多空间，常用控件更容易点到。
- 支持在画板内编辑带横线的多行文字并调整行距。统一文字和表格的选中、编辑行为，支持多选和尺寸调整。
- 图片页和创作页共用蓝牙传图偏好。可分别设定直传与写图槽的确认间隔，设备或链路不支持多包时会回退到逐包确认。改进进度显示，重试成功后清除上一轮的错误提示。
- 调整低电量提示颜色，方便识别电量偏低的设备。

## 固件与烧录

- 修复 OM6626 基础版待机电流偏高的问题。
- 同步 nRF52832、nRF52811 和 DA14585 有线烧录工具对屏幕参数的离线校验。首次安装仍需按板型选用相应的 Full 包和配置。

## English

Version 0.2.2.3 remains the current stable release. Final 0.2.3.4 downloads and hardware results are still being checked. [Stable 0.2.2.3](https://github.com/solar2ain/ink-tag/releases/tag/v0.2.2.3-20261201.1)

### Screen settings

- Set the controller resolution, visible area, X/Y offsets and orientation separately. When replacing a panel, match its controller, colours and driver profile before adjusting the visible area.
- Use visible-area offsets to move the image away from a bezel or align its edges. Changing the controller resolution alters the write window and can change the refresh sequence on some panels. Start with the factory settings and check the edges with a clear screen or a bordered image.

### WebUI

- Creation templates preview and open faster. The mobile editor gives the canvas more space and makes common controls easier to reach.
- Edit ruled multiline text directly on the canvas and adjust line spacing. Text and table editing follow the same selection behaviour, with multi-select and resizing.
- The Image and Creation pages share separate Bluetooth confirmation preferences for direct transfers and gallery writes. Transfers fall back to one packet at a time when needed. Progress updates are smoother, and a successful retry clears the previous error.
- Updates the low-battery indicator so low-voltage devices are easier to spot.

### Firmware and flashing

- Fixes high standby current on OM6626 BASIC.
- Aligns offline screen checks in the nRF52832, nRF52811 and DA14585 wired flashing tools with the new settings. For first installation, use the Full package and configuration for your board.
