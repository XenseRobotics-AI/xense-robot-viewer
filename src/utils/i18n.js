/**
 * 国际化工具 - 支持中文和英文
 */

// 获取版本号（构建时会替换为实际版本号）
const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export const translations = {
    'zh-CN': {
        'xacroSourceOnly': '此文件没有可独立预览的模型，已显示源码。',
        'xacroLoadError': 'Xacro 加载失败。请确认已打开包含引用文件的 ROS 包目录。',
        'stepLoading': '正在导入 STEP。',
        'stepLoadError': '无法导入 STEP 文件。',
        'cadAssemblySize': '装配 (X × Y × Z)',
        'cadPartSize': '零件 (X × Y × Z)',
        'cadPart': '零件',
        'cadPickPart': '点选零件',
        'cadIsolate': '孤立所选',
        'cadRestore': '恢复全部',
        'cadSection': '剖切',
        'cadSectionOff': '关闭',
        'cadSectionPosition': '剖切位置',
        // 顶部控制栏
        'visual': '视觉',
        'collision': '碰撞',
        'collisionComparison': '碰撞对照',
        'collisionComparisonHint': '点击切换碰撞显示。Shift＋点击或 Shift＋Enter 切换青色线框对照。',
        'usdNoCollision': '当前 USD 未声明碰撞体。',
        'usdCollisionUnavailable': '当前 USD 声明了碰撞体，但未能读取可绘制的碰撞几何。',
        'usdNoCOM': '当前 USD 未声明可显示的质心。',
        'usdNoInertia': '显示惯量需要有效的质量、质心和惯量声明。',
        'usdNoAxes': '当前 USD 没有可显示的刚体坐标系。',
        'com': '质心',
        'inertia': '惯量',
        'axes': '坐标轴',
        'jointAxes': '关节轴',
        'shadow': '阴影',
        'lighting': '光照',
        'grid': '网格',
        'files': '文件',
        'joints': '关节',
        'structure': '结构',
        'edit': '编辑',
        'animation': '动画',
        'help': '帮助',
        'theme': '主题',
        'language': '语言',
        'viewOrientation': '视角方向',
        'alignViewAxis': '沿轴查看',
        'flipViewAxis': '再次点击查看反面',
        'viewerActions': '查看器快捷操作',
        'measureLinks': '测量',
        'linkMeasurementTitle': '连杆位姿测量',
        'closeLinkMeasurement': '关闭测量',
        'linkMeasurementPick': '在视口中依次点击 A、B 的坐标轴。点击任一轴即可选中整个坐标系。',
        'linkMeasurementReference': 'A · 参考连杆',
        'linkMeasurementTarget': 'B · 目标连杆',
        'linkMeasurementEmpty': '选择连杆',
        'resetLinkMeasurement': '清除选择',
        'linkMeasurementFrame': 'Link B 相对 Link A 的位姿 · 固定轴 RPY',
        'linkMeasurementInvalid': '连杆坐标系含缩放、镜像或无效变换，无法计算刚体位姿。',
        'linkMeasurementUnavailable': '请加载至少有两个连杆的机器人模型',
        'linkMeasurementSimulation': '暂停 MuJoCo 仿真后可测量连杆',
        'poseZero': '零位置',
        'poseInitial': '初始位置',
        'poseZeroHint': '将所有可动关节设为零位置',
        'poseInitialHint': '恢复当前工位配置的初始位置',
        'poseNoModel': '请先加载机器人模型',
        'poseLoading': '正在读取初始位置配置',
        'poseMissing': '请加载包含当前工位 config/start_pose.robotanim.json 的完整资产目录',
        'poseInvalid': '初始位置配置无效或与当前机器人不匹配',

        // 面板标题
        'fileList': '文件',
        'jointControl': '关节',
        'modelStructure': '结构',
        'codeEditor': '编辑',
        'animationEditor': '动画编辑器',
        'animationExperimental': '实验功能 · 仍在开发中',

        // 动画编辑器
        'autoKey': '自动关键帧',
        'addKeyframe': '添加关键帧',
        'deleteKeyframe': '删除关键帧',
        'time': '时间',
        'duration': '时长',
        'loop': '循环',
        'importAnimation': '导入',
        'exportAnimation': '导出',
        'animationNoModel': '请加载 URDF、Xacro 或 MJCF 模型后制作动画。',
        'animationHint': '双击轨道添加关键帧；拖动菱形可调整关键帧时间。',
        'dopeSheet': '时间表',
        'graphView': '曲线',
        'addMarker': '标记',
        'addMedia': '媒体',
        'snapFrames': '吸附 30fps',
        'zoom': '缩放',
        'keyTime': '关键帧时间',
        'keyValue': '数值',
        'interpolation': '插值',
        'autoSmooth': '自动平滑',
        'smooth': '平滑',
        'broken': '自由手柄',
        'linear': '线性',
        'step': '阶跃',
        'selectionHint': 'Shift 多选，Ctrl/Cmd 切换选择，拖动空白区域框选。',
        'animationName': '动画名称',
        'markerName': '标记名称',
        'animationGuideStartTitle': '先记录起始姿势',
        'animationGuideStartText': '保持模型当前姿势，点击“记录起始姿势”。系统会记录全部关节并自动前进 1 秒。',
        'animationGuideStartButton': '记录起始姿势',
        'animationGuideAdjustTitle': '调整下一个姿势',
        'animationGuideAdjustText': '时间已到 {time}。在左侧关节面板拖动滑块，自动关键帧会记录变化；完成后继续。',
        'animationGuideContinueTitle': '继续添加姿势',
        'animationGuideContinueText': '已有 {count} 个姿势时间点，当前 {time}。调整模型后记录并前进，或直接播放预览。',
        'animationGuideRecord': '记录当前姿势',
        'animationGuideNext': '记录并前进 1 秒',
        'animationGuidePlay': '播放',
        'animationPoseRecorded': '已在 {time} 记录 {count} 个关节',
        'animationPoseRecordedNext': '姿势已记录，时间已前进到 {time}',
        'animationAutoKeyOn': '自动关键帧已开启：调整关节后会自动记录',
        'animationAutoKeyOff': '自动关键帧已关闭',
        'animationAutoKeyed': '已自动记录 {joint} · {time}',
        'animationImported': '已导入动画“{name}”',
        'animationAdd': '添加',
        'animationAddPose': '记录当前完整姿势',
        'animationAddPoseNext': '记录姿势并前进 1 秒',
        'animationAddSelectedKey': '仅给选中轨道添加关键帧',
        'animationAddMedia': '添加音频或视频',
        'animationAddEvent': '添加事件轨道',
        'animationAddMarker': '添加时间标记',
        'animationSavePose': '保存为可复用姿势',
        'animationKeySavedPose': '记录已保存姿势',
        'animationAudioReactive': '从音频生成关键帧',

        // 关节控制
        'radian': '弧度',
        'degree': '角度',
        'reset': '重置',
        'limits': '限位',

        // MuJoCo 仿真
        'mujocoReset': '重置',
        'mujocoSimulate': '仿真',
        'mujocoPause': '暂停',

        // 代码编辑器
        'reload': '重新加载',
        'download': '下载',
        'saved': '已保存',
        'unsaved': '未保存',
        'noFileOpen': '未打开文件',

        // 帮助对话框
        'helpTitle': `Robot Viewer v${APP_VERSION}`,
        'about': '关于',
        'aboutContent': 'Robot Viewer 是一个基于 Three.js 的网页端机器人模型 3D 查看器，提供直观的可视化界面，帮助您在浏览器中查看和分析机器人的结构、关节和物理属性，无需安装任何软件。<br><br>格式支持：URDF、Xacro、MJCF、USD（部分支持）<br>机器人类型：串联、分支结构及 MJCF 并联机构<br>并联机构支持关节联动，调整姿态时自动保持闭环。<br><br>由 <strong>范子琦</strong> 开发。',
        'projectHome': '项目主页',
        'email': '邮箱',
        'myGithub': '我的GitHub',
        'operations': '操作指南',
        'leftDrag': '左键拖动',
        'rotateView': '旋转视角',
        'rightDrag': '右键拖动',
        'panView': '平移视角',
        'scroll': '滚轮',
        'zoom': '缩放视图',
        'clickModel': '点击模型',
        'controlJoint': '控制关节（可拖动）',
        'helperScale': '辅助标记',
        'helperScaleHint': '同步调整坐标轴、关节轴和质心标记的大小与粗细（10%–100%）；碰撞体与惯性盒保持真实尺寸',
        'isolationMode': '孤立显示中',
        'isolationExitHint': 'Ctrl + 点击空白处退出 · 属性已锁定',
        'exitIsolation': '退出孤立显示',
        'isolatePart': '孤立显示零件',
        'dragFile': '拖拽文件',
        'loadModel': '加载机器人模型',
        'contact': '联系方式',
        'support': '支持',

        // 其他
        'noFolder': '未加载文件夹',
        'noModel': '未加载模型',
        'load': '加载',
        'loadFiles': '加载文件',
        'loadFolder': '加载文件夹',
        'lastFolder': '上次文件夹（浏览器可见路径）',
        'expandRecentWorkspace': '展开最近文件夹详情',
        'collapseRecentWorkspace': '折叠最近文件夹详情',
        'openLastFolder': '打开上次文件夹',
        'openingLastFolder': '正在打开…',
        'reselectLastFolder': '重新选择上次文件夹',
        'chooseOtherFolder': '选择文件夹',
        'forgetWorkspaces': '清除记录',
        'lastViewedFile': '上次查看',
        'restoreWorkspaceOnStart': '启动时恢复上次文件夹和文件',
        'restoreWorkspaceHint': '仅在已有读取权限时自动恢复；共用浏览器时可关闭，或清除本机记录',
        'folderPathPrivacy': '浏览器仅提供文件夹名称和内部相对路径，无法取得完整本机路径',
        'folderPermissionNeeded': '请点击“打开上次文件夹”并允许读取；不会请求写入权限。',
        'lastFolderUnavailable': '上次文件夹已移动、删除或不可访问，请重新选择文件夹。',
        'folderOpenFailed': '无法读取文件夹，请检查读取权限或重新选择。',
        'lastFileMissing': '上次文件已移动、删除或不再支持，已打开可用的默认文件。',
        'lastFileLoadFailed': '文件加载失败，未覆盖上次成功查看的记录，请在文件树中选择其他文件。',
        'folderHasNoModels': '文件夹中没有可查看的模型文件。',
        'recentStorageUnavailable': '浏览器无法保存记录，本次会话仍可使用；关闭页面后记录可能丢失。',
        'orClickButton': '或点击下面的按钮加载',
        'noControllableJoints': '未找到可控制关节',
        'closedChainReady': '闭链约束已闭合',
        'closedChainPartial': '此模型含有暂未支持的约束',
        'actuatedJoint': '驱动',
        'springJoint': '弹性',
        'springJointHint': '弹簧关节；刚性网格不显示弹簧弯曲，较大偏转时外观可能出现间隙',
        'closedChainUnreachable': '此位置无法闭合，已保留上一姿态',
        'clickToEditMin': '点击编辑下限',
        'clickToEditMax': '点击编辑上限',
        'dropHint': '拖拽模型文件或文件夹到页面任意位置',
        'dropHintSub': '支持 URDF、Xacro、MJCF、USD 和 STEP/STP<br>支持拖拽文件夹以加载网格文件',
        'graphHint': '拖动: 移动 | 滚轮: 缩放 | 右键: 隐藏/显示 | Ctrl+左键: 测量',
        'copyright': '© 2025 范子琦 版权所有。',

        // 模型信息
        'type': '类型',
        'links': 'Links',
        'joints': '关节',
        'controllable': '可控',
        'rootLink': '根Link',

        // 悬浮信息
        'linkName': 'Link名称',
        'jointName': '关节',
        'mass': '质量',
        'mergedLinks': '合并的Links',

        // 文件类型
        'model': '模型',
        'mesh': '网格',
        'link': '链接',

        // 单位
        'kg': 'kg',
        'rad': 'rad',
        'deg': 'deg',
        'm': 'm',

        // 状态消息
        'loading': '正在加载',
        'unsupportedFormat': '不支持的文件格式',
        'loadFailed': '加载失败',
        'noSupportedFiles': '未找到支持的文件（URDF, Xacro, MJCF, DAE, STL, OBJ）',
        'loadSuccess': '模型加载成功',
        'cannotLoadMesh': '无法加载 mesh 文件',

        // 编辑器消息
        'unsavedChanges': '您有未保存的更改，确定要关闭吗？',
        'newFile': '新文件.xml',
        'noFileToReload': '没有可重新加载的文件',
        'saveFirst': '请先保存为文件后再加载',
        'reloadingModel': '正在重新加载模型...',
        'modelReloaded': '模型已重新加载（未保存）',
        'reloadFailed': '重新加载失败',
        'downloadFailed': '下载失败',
        'fileDownloaded': '文件已下载',
        'emptyContent': '编辑器内容为空，无法加载',
        'fileType': '文件类型'
    },
    'en-US': {
        'xacroSourceOnly': 'This file has no standalone model to preview. Showing its source.',
        'xacroLoadError': 'Xacro loading failed. Open the ROS package folder containing the referenced files.',
        'stepLoading': 'Importing STEP file.',
        'stepLoadError': 'Could not import STEP file.',
        'cadAssemblySize': 'Assembly (X × Y × Z)',
        'cadPartSize': 'Part (X × Y × Z)',
        'cadPart': 'Part',
        'cadPickPart': 'Select a part',
        'cadIsolate': 'Isolate selected',
        'cadRestore': 'Restore all',
        'cadSection': 'Section',
        'cadSectionOff': 'Off',
        'cadSectionPosition': 'Section position',
        // Top control bar
        'visual': 'Visual',
        'collision': 'Collision',
        'collisionComparison': 'Compare collisions',
        'collisionComparisonHint': 'Click to toggle collision visibility. Shift+click or Shift+Enter toggles the cyan wireframe comparison.',
        'usdNoCollision': 'This USD stage has no authored colliders.',
        'usdCollisionUnavailable': 'This USD stage declares colliders whose geometry could not be read.',
        'usdNoCOM': 'This USD stage has no authored center of mass to display.',
        'usdNoInertia': 'Displaying inertia requires a valid mass, center of mass and inertia.',
        'usdNoAxes': 'This USD stage has no rigid body frames to display.',
        'com': 'COM',
        'inertia': 'Inertia',
        'axes': 'Axes',
        'jointAxes': 'Joint Axes',
        'shadow': 'Shadow',
        'lighting': 'Lighting',
        'grid': 'Grid',
        'files': 'Files',
        'joints': 'Joints',
        'structure': 'Structure',
        'edit': 'Edit',
        'animation': 'Animation',
        'help': 'Help',
        'theme': 'Theme',
        'language': 'Language',
        'viewOrientation': 'View orientation',
        'alignViewAxis': 'View along axis',
        'flipViewAxis': 'Click again for the opposite view',
        'viewerActions': 'Viewer actions',
        'measureLinks': 'Measure',
        'linkMeasurementTitle': 'Measure link pose',
        'closeLinkMeasurement': 'Close measurement',
        'linkMeasurementPick': 'Click an axis of frame A, then an axis of frame B. Any axis selects its entire frame.',
        'linkMeasurementReference': 'A · Reference link',
        'linkMeasurementTarget': 'B · Target link',
        'linkMeasurementEmpty': 'Select a link',
        'resetLinkMeasurement': 'Clear selection',
        'linkMeasurementFrame': 'Link B in the Link A frame · fixed-axis RPY',
        'linkMeasurementInvalid': 'A link frame has scale, reflection or an invalid transform. A rigid pose cannot be calculated.',
        'linkMeasurementUnavailable': 'Load a robot model with at least two links',
        'linkMeasurementSimulation': 'Pause MuJoCo simulation to measure links',
        'poseZero': 'Zero pose',
        'poseInitial': 'Initial pose',
        'poseZeroHint': 'Set all movable joints to zero',
        'poseInitialHint': 'Restore the current workcell\'s configured initial pose',
        'poseNoModel': 'Load a robot model first',
        'poseLoading': 'Reading the initial pose configuration',
        'poseMissing': 'Load the complete asset directory containing this workcell\'s config/start_pose.robotanim.json',
        'poseInvalid': 'The initial pose configuration is invalid or belongs to another robot',

        // Panel titles
        'fileList': 'Files',
        'jointControl': 'Joints',
        'modelStructure': 'Structure',
        'codeEditor': 'Editor',
        'animationEditor': 'Animation Editor',
        'animationExperimental': 'Experimental · In development',

        // Animation editor
        'autoKey': 'Auto Key',
        'addKeyframe': 'Add Key',
        'deleteKeyframe': 'Delete Key',
        'time': 'Time',
        'duration': 'Duration',
        'loop': 'Loop',
        'importAnimation': 'Import',
        'exportAnimation': 'Export',
        'animationNoModel': 'Load a URDF, Xacro or MJCF model to animate it.',
        'animationHint': 'Double-click a track to add a keyframe. Drag a diamond to move it.',
        'dopeSheet': 'Dope Sheet',
        'graphView': 'Graph',
        'addMarker': 'Marker',
        'addMedia': 'Media',
        'snapFrames': 'Snap 30fps',
        'zoom': 'Zoom',
        'keyTime': 'Key Time',
        'keyValue': 'Value',
        'interpolation': 'Interpolation',
        'autoSmooth': 'Auto Smooth',
        'smooth': 'Smooth',
        'broken': 'Broken',
        'linear': 'Linear',
        'step': 'Step',
        'selectionHint': 'Shift adds, Ctrl/Cmd toggles, and dragging empty space box-selects.',
        'animationName': 'Animation name',
        'markerName': 'Marker name',
        'animationGuideStartTitle': 'Record the starting pose',
        'animationGuideStartText': 'Leave the model in its current pose. This records every joint and moves the playhead forward by one second.',
        'animationGuideStartButton': 'Record starting pose',
        'animationGuideAdjustTitle': 'Create the next pose',
        'animationGuideAdjustText': 'The playhead is at {time}. Adjust joints in the Joints panel; Auto Key records each change. Continue when the pose is ready.',
        'animationGuideContinueTitle': 'Keep adding poses',
        'animationGuideContinueText': '{count} pose times are ready. You are at {time}; adjust the model, record and advance, or preview the result.',
        'animationGuideRecord': 'Record current pose',
        'animationGuideNext': 'Record and advance 1s',
        'animationGuidePlay': 'Play',
        'animationPoseRecorded': 'Recorded {count} joints at {time}',
        'animationPoseRecordedNext': 'Pose recorded; moved to {time}',
        'animationAutoKeyOn': 'Auto Key is on: joint changes will be recorded',
        'animationAutoKeyOff': 'Auto Key is off',
        'animationAutoKeyed': 'Auto-keyed {joint} at {time}',
        'animationImported': 'Imported “{name}”',
        'animationAdd': 'Add',
        'animationAddPose': 'Record current pose',
        'animationAddPoseNext': 'Record pose and advance 1s',
        'animationAddSelectedKey': 'Key selected track only',
        'animationAddMedia': 'Add audio or video',
        'animationAddEvent': 'Add event track',
        'animationAddMarker': 'Add time marker',
        'animationSavePose': 'Save reusable pose',
        'animationKeySavedPose': 'Key saved pose',
        'animationAudioReactive': 'Generate keys from audio',

        // Joint control
        'radian': 'Radian',
        'degree': 'Degree',
        'reset': 'Reset',
        'limits': 'Limits',

        // MuJoCo simulation
        'mujocoReset': 'Reset',
        'mujocoSimulate': 'Simulate',
        'mujocoPause': 'Pause',

        // Code editor
        'reload': 'Reload',
        'download': 'Download',
        'saved': 'Saved',
        'unsaved': 'Unsaved',
        'noFileOpen': 'No File Open',

        // Help dialog
        'helpTitle': `Robot Viewer v${APP_VERSION}`,
        'about': 'About',
        'aboutContent': 'Robot Viewer is a web-based 3D viewer for robot models and scenes. Built on top of Three.js, it provides an intuitive interface for visualizing, editing, and simulating robots directly in the browser without any installation required. This tool helps you visualize and analyze robot structures, joints, and physical properties.<br><br>Format Support: URDF, Xacro, MJCF, USD (partial support)<br>Robot Types: Serial and branched robots, plus MJCF parallel mechanisms<br>Linked joints automatically maintain closed chains while editing parallel mechanism poses.<br><br>Developed by <strong>Ziqi Fan</strong>.',
        'projectHome': 'Project Home',
        'email': 'Email',
        'myGithub': 'My GitHub',
        'operations': 'Operations',
        'leftDrag': 'Left Drag',
        'rotateView': 'Rotate View',
        'rightDrag': 'Right Drag',
        'panView': 'Pan View',
        'scroll': 'Scroll',
        'zoom': 'Zoom',
        'clickModel': 'Click Model',
        'controlJoint': 'Control Joint (Draggable)',
        'helperScale': 'Marker size',
        'helperScaleHint': 'Scale axes, joint arrows and COM markers together (10%–100%); collision and inertia boxes retain physical dimensions',
        'isolationMode': 'Part isolation active',
        'isolationExitHint': 'Ctrl + click empty space to exit · Properties locked',
        'exitIsolation': 'Exit isolation',
        'isolatePart': 'Isolate part',
        'dragFile': 'Drag File',
        'loadModel': 'Load Robot Model',
        'contact': 'Contact',
        'support': 'Support',

        // Others
        'noFolder': 'No Folder Loaded',
        'noModel': 'No Model Loaded',
        'load': 'Load',
        'loadFiles': 'Load Files',
        'loadFolder': 'Load Folder',
        'lastFolder': 'Last folder (browser-visible path)',
        'expandRecentWorkspace': 'Expand recent folder details',
        'collapseRecentWorkspace': 'Collapse recent folder details',
        'openLastFolder': 'Open last folder',
        'openingLastFolder': 'Opening…',
        'reselectLastFolder': 'Reselect last folder',
        'chooseOtherFolder': 'Choose folder',
        'forgetWorkspaces': 'Clear history',
        'lastViewedFile': 'Last viewed',
        'restoreWorkspaceOnStart': 'Restore last folder and file on startup',
        'restoreWorkspaceHint': 'Restore automatically only when read access is already granted; disable or clear history on shared browsers',
        'folderPathPrivacy': 'Browsers expose folder names and relative paths, not the full local filesystem path',
        'folderPermissionNeeded': 'Click “Open last folder” and allow read access; write access is not requested.',
        'lastFolderUnavailable': 'The last folder was moved, deleted, or is unavailable. Choose the folder again.',
        'folderOpenFailed': 'Cannot read this folder. Check read access or choose it again.',
        'lastFileMissing': 'The last file was moved, deleted, or is unsupported. An available default file was opened.',
        'lastFileLoadFailed': 'Loading failed. The last successful selection was retained; choose another file in the tree.',
        'folderHasNoModels': 'This folder contains no viewable model files.',
        'recentStorageUnavailable': 'Browser storage is unavailable. This session still works; records may be lost after closing the page.',
        'orClickButton': 'or click the button below to load',
        'noControllableJoints': 'No Controllable Joints Found',
        'closedChainReady': 'Closed-chain constraints satisfied',
        'closedChainPartial': 'This model includes unsupported constraints',
        'actuatedJoint': 'Drive',
        'springJoint': 'Spring',
        'springJointHint': 'Spring joint; rigid meshes do not show spring bending and may separate visually at large deflections',
        'closedChainUnreachable': 'Position cannot close the chain; previous pose restored',
        'clickToEditMin': 'Click to edit minimum',
        'clickToEditMax': 'Click to edit maximum',
        'dropHint': 'Drag and drop model files or folders anywhere',
        'dropHintSub': 'Supports URDF, Xacro, MJCF, USD and STEP/STP<br>Drop folders to load mesh files',
        'graphHint': 'Drag: Move | Scroll: Zoom | Right-click: Hide/Show | Ctrl+Click: Measure',
        'copyright': '© 2025 Ziqi Fan. All rights reserved.',

        // Model info
        'type': 'Type',
        'links': 'Links',
        'joints': 'Joints',
        'controllable': 'Controllable',
        'rootLink': 'Root Link',

        // Hover info
        'linkName': 'Link Name',
        'jointName': 'Joint',
        'mass': 'Mass',
        'mergedLinks': 'Merged Links',

        // File types
        'model': 'Model',
        'mesh': 'Mesh',
        'link': 'Link',

        // Units
        'kg': 'kg',
        'rad': 'rad',
        'deg': 'deg',
        'm': 'm',

        // Status messages
        'loading': 'Loading',
        'unsupportedFormat': 'Unsupported file format',
        'loadFailed': 'Load failed',
        'noSupportedFiles': 'No supported files found (URDF, Xacro, MJCF, DAE, STL, OBJ)',
        'loadSuccess': 'Model loaded successfully',
        'cannotLoadMesh': 'Cannot load mesh file',

        // Editor messages
        'unsavedChanges': 'You have unsaved changes. Are you sure you want to close?',
        'newFile': 'newfile.xml',
        'noFileToReload': 'No file to reload',
        'saveFirst': 'Please save the file first before loading',
        'reloadingModel': 'Reloading model...',
        'modelReloaded': 'Model reloaded (unsaved)',
        'reloadFailed': 'Reload failed',
        'downloadFailed': 'Download failed',
        'fileDownloaded': 'File downloaded',
        'emptyContent': 'Editor content is empty, cannot load',
        'fileType': 'File Type'
    }
};

class I18n {
    constructor() {
        // 检测浏览器语言
        const browserLang = this.detectBrowserLanguage();
        // 从localStorage读取语言设置，如果没有则使用浏览器语言
        this.currentLang = localStorage.getItem('language') || browserLang;
    }

    /**
     * 检测浏览器语言
     */
    detectBrowserLanguage() {
        const lang = navigator.language || navigator.userLanguage;
        // 如果浏览器语言是中文（包括zh, zh-CN, zh-TW等），返回zh-CN
        if (lang.toLowerCase().startsWith('zh')) {
            return 'zh-CN';
        }
        // 否则默认返回英文
        return 'en-US';
    }

    /**
     * 获取翻译文本
     */
    t(key) {
        const lang = translations[this.currentLang] || translations['zh-CN'];
        return lang[key] || key;
    }

    /**
     * 切换语言
     */
    setLanguage(lang) {
        if (translations[lang]) {
            this.currentLang = lang;
            localStorage.setItem('language', lang);
            this.updatePageLanguage();
        }
    }

    /**
     * 获取当前语言
     */
    getCurrentLanguage() {
        return this.currentLang;
    }

    /**
     * 更新页面上所有带有data-i18n属性的元素
     */
    updatePageLanguage() {
        // 更新所有带有data-i18n属性的元素
        document.querySelectorAll('[data-i18n]').forEach(element => {
            const key = element.getAttribute('data-i18n');
            const text = this.t(key);

            // 如果是input或textarea，更新placeholder
            if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
                element.placeholder = text;
            } else {
                // 如果包含HTML标签（如<br>），使用innerHTML
                if (text.includes('<br>') || text.includes('<strong>')) {
                    element.innerHTML = text;
                } else {
                    element.textContent = text;
                }
            }
        });

        document.querySelectorAll('[data-i18n-title]').forEach(element => {
            element.title = this.t(element.getAttribute('data-i18n-title'));
        });
        document.querySelectorAll('[data-i18n-aria-label]').forEach(element => {
            element.setAttribute('aria-label', this.t(element.getAttribute('data-i18n-aria-label')));
        });

        // 更新HTML lang属性
        document.documentElement.lang = this.currentLang;
    }

    /**
     * 初始化页面语言
     */
    init() {
        this.updatePageLanguage();
    }
}

// 创建全局实例
export const i18n = new I18n();
