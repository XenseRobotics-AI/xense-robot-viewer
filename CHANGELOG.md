# 版本变更记录

Xense Robot Viewer 使用 `vYYYY.MM.DD.rc.N` 标记候选版本，按北京时间倒序记录。每个版本可通过同名 Git 标签获取源码。2026 年 10 月和 11 月的记录补录自变基前各日期的最后一个 Xense 提交。

## v2026.12.03.rc.1 — 新增 STEP 装配检查、Xacro 预览与 NVIDIA SimReady 校验

- **STEP / STP** 支持点选和孤立装配实例、以毫米查看零件及装配的三轴尺寸，并可沿 X、Y、Z 移动剖切面。首次打开 CAD 时按需加载 OpenCascade。[STEP 操作说明](docs/usage.zh-CN.md#查看-step-装配)
- **Xacro** 支持从文件树直接预览所选零件或装配，解析 ROS 包与相对引用，并用默认参数展开零件。只含材质或缺少必要参数时，显示所选文件的源码与原因。小尺寸相机零件也能完整进入视野。[Xacro 预览](docs/usage.zh-CN.md#预览-urdfxacro)
- **物理属性和模型体检** 以 g、cm³ 和 g/cm³ 显示质量、闭合实体体积和平均密度，提供实心 PLA、6061-T6 铝与 Q235 钢的参考。体检核对 STL 实体的质量、质心、惯量与几何包络，检查碰撞模型缺失、加载失败或单连杆超过 15,000 个碰撞三角面的情况。纯坐标系连杆跳过惯性检查，装饰网格的非均匀缩放也不会使整条连杆标红。报告可核对厂商来源、独立质量记录和 SHA-256。[体检实现](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/064a9c8)
- **视口检查** 支持 Shift 点击“碰撞”叠加青色线框。体检条目和实体用红、棕、白分别表示错误、警告和提示。点选条目可孤立零件并查看包络、声明质心或异常惯量轴。孤立时保留配色、透明度和已开启的辅助标记。[碰撞与证据显示](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/3e76304) · [孤立显示修复](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/bd71e76)
- **NVIDIA SimReady** 可从文件树选中 USD，在本机按 `Robot-Body@4.0.0` 或 `Robot-Gripper@4.0.0` 运行官方检查。面板显示运行状态与逐条诊断，支持打开最近报告、导入和下载官方 JSON。遇到多个相同副本时，可指定原文件路径。[安装与操作说明](docs/usage.zh-CN.md#使用-nvidia-simready-检查-usd)
- **上游同步** 纳入 v1.5.1（`80047f4`）的 MJCF 闭链联动、`<attach>` 装配、`fromto` 朝向修复、六向视角和移动端布局。打开目录时保留最近文件与 Xense 默认工位的优先级。另附可运行的铰链示例及中英文上手说明。[上游版本](https://github.com/fan-ziqi/robot_viewer/releases/tag/v1.5.1) · [铰链示例](examples/hinge) · [中文快速上手](docs/usage.zh-CN.md#第一次打开模型)

## v2026.11.26.rc.1 — USD 机器人关节摆姿与属性查看

- 在主视口打开 USD、USDA、USDC 和 USDZ，可用滑条或拖动连杆摆姿、切换关节限位，并查看刚体属性、prim 路径与引用资源。使用 Hugging Face USD Web Viewer 加载 USD。[原始提交](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/aa1c45d)

## v2026.11.06.rc.1 — 修正固定平台悬浮信息与开发服务器文件监听

- 悬停在通过固定关节连接到基座的零件上时，显示实际基座信息并保留零件名。遇到可动关节或进入孤立模式时，显示当前零件的信息。[悬浮信息修复](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/e129674)
- 开发服务器遇到原生文件监听数量限制时自动改用轮询，使本地预览可以正常启动。[原始提交](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/cb264c7)

## v2026.10.16.rc.1 — 零件孤立显示、辅助标记缩放与工作目录恢复

- Ctrl 点击可孤立零件并锁定属性，视口上方提供退出入口。辅助标记可按 10% 至 100% 缩放，默认 50%。
- 支持重新打开最近的工作目录，并恢复该目录上次查看的文件。[原始提交](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/0393a1d)

## v2026.10.14.rc.1 — 明确连杆面片统计与文件大小

- 面片统计按所选连杆计数，分别显示视觉和碰撞几何。没有已加载几何时显示零并说明原因。文件大小使用十进制 MB，整机 URDF 文件大小单独列出。[原始提交](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/dfd5e28)

## v2026.10.12.rc.1 — 建立 Xense 查看器、预设姿态与模型检查入口

- 建立 Xense 独立仓库，加入零位置、初始位置与默认 TacCap 工位选择。[仓库起点](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/eef1b91)
- 新增物理属性、来源、面片统计和模型体检入口。可查看连杆与整机的质量、质心、惯量，核对来源清单和 SHA-256，并导出体检报告。[原始提交](https://github.com/XenseRobotics-AI/xense-robot-viewer/commit/34afd92)

## v1.3.2 — 继承的上游版本（2026-09-03）

- 上游修复了同名网格资源的识别问题。[标签对应的源码](https://github.com/XenseRobotics-AI/xense-robot-viewer/tree/v1.3.2)
