# Changelog

本文件记录 Xense Robot Viewer 中用户可见的变化。新条目写入 **Unreleased**。发布时将该节归入实际标签和日期，用空的 Unreleased 节继续记录。

## Unreleased

### Added

- 在「模型体检报告」右侧新增「NVIDIA SimReady」。本机可对 USD 运行官方整机或夹爪规范，展开规则诊断、查看最近报告、导入或下载官方 JSON。
- 将 Xense 分支变基到上游 v1.5.1（`80047f4`）。新增 MJCF 闭链联动与 `<attach>` 装配、六向视角和移动端布局，并合入 `fromto` 几何朝向修复。上次打开记录和 Xense 默认工位继续优先，普通 MJCF 文件夹优先打开机器人 XML。[上游版本](https://github.com/fan-ziqi/robot_viewer/releases/tag/v1.5.1)
- STEP / STP 装配支持点选实例、孤立与恢复、按毫米查看装配及零件的三轴尺寸，并可沿 X、Y、Z 移动剖切面。OpenCascade 在首次打开 CAD 时按需加载。
- Shift 点击“碰撞”可叠加青色碰撞线框。点击体检条目可在孤立零件上查看相应的几何包络、已声明质心与可定位的异常惯量轴。

- 可在主视口预览 USD、USDA、USDC 和 USDZ，使用滑条或直接拖动连杆摆姿，切换关节限位，并查看刚体属性、prim 路径与引用资源。[USD 集成记录](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/aa1c45d)
- 支持从文件树预览选中的 Xacro 零件或装配。查看器按 ROS 包和相对路径解析引用，带默认参数的独立零件可直接生成模型。只含材质或缺少必要参数时，显示所选文件的源码与说明。[Xacro 预览记录](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/e5dd395)
- 物理属性面板显示质量（g）、闭合实体体积（cm³）和平均密度（g/cm³）。新增实心 PLA、6061-T6 铝和 Q235 钢的密度参考。
- 模型体检报告检查 STL 连杆的质量、质心和惯量，核对质心与惯量的几何包络，识别缺失、加载失败及超过每个连杆 15,000 三角面的碰撞模型。报告可对照厂商来源清单、独立质量记录和 SHA-256 校验结果。
- 体检条目与实体按严重程度同步标色。质量、质心和惯量错误标红，碰撞面数超限标棕，密度等提示标白。点击连杆条目可孤立零件，在打开的报告中可继续切换。[体检功能记录](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/0282b27)
- 支持零位置与初始位置、辅助标记缩放、Ctrl 点击孤立显示和最近工作目录恢复。[姿态与检查](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/34afd92) · [孤立显示与目录恢复](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/0393a1d)
- 新增可直接打开的铰链示例及中英文上手说明。[示例目录](examples/hinge) · [中文操作说明](docs/usage.zh-CN.md)

### Fixed

- 孤立零件时保留模型材质、透明度和已开启的辅助标记。可在孤立状态下查看质心、坐标轴和惯量，并继续使用碰撞对照或体检标色。
- 已选中 USD 时，SimReady 的「运行官方检查」可直接启动。面板显示所选路径和运行状态，定位失败或遇到同一文件的多个副本时可手动指定原文件。
- 加载 Xacro 时保留所点击的文件、编辑器与来源路径，并在仅能查看源码时清除上一个模型。小尺寸相机零件自动适配视图时可完整显示。
- 纯坐标系连杆跳过实体惯性检查。装饰网格使用各轴不同的正缩放系数时，不再触发物理警告或使整条连杆标红。
- 修正固定平台的悬浮连杆名称和连杆自身的面片统计。开发服务器遇到原生文件监听数限制时会自动切换为轮询。[悬浮信息](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/e129674) · [面片统计](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/dfd5e28) · [文件监听](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/cb264c7)

## v1.3.2 · 2026-09-03

继承的上游版本标签。此版本修复了同名网格资源的识别问题。[标签对应的源码](https://github.com/XenseRobotics-AI/xense-robot-viewer/tree/v1.3.2)
