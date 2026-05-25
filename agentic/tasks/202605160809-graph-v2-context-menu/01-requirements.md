# 01 需求分析 —— V2 节点右键菜单

## 文档信息

- Task ID: 202605160809-graph-v2-context-menu
- 任务等级: A 级（常规任务）
- 日期: 2026-05-16
- 隶属阶段: 阶段 B（被砍功能 V2 化重做）—— B5

## 需求背景

阶段 B 的目标是把 G6（_legacy/）里真正有价值、但 V2（_v2/）默认欠缺的功能，按 V2 范式重做到 _v2/ 里。前序条目 B1–B4 已经完成 Search 跳转、Bookmark、6 种 Analysis、PathFinder。

本条 B5 关注一个高频但容易被忽略的入口聚合：节点右键菜单。当前 V2 的节点操作分散在多个面板按钮（侧栏 Focus/Expand、Bookmark 列表、Analysis 抽屉等），用户每次都要把节点先选中、再去找按钮，对探索式分析（"看着这个节点想立刻知道它的 callers"）非常不友好。G6 时代有过类似 GraphContextMenu，但 V2 还没有。

## 目标

- 在 V2 渲染层（React Flow）上的可见**业务节点**（非容器、非 layer-cluster）右键点击时，弹出一个浮层菜单，聚合常用操作
- 操作至少覆盖：聚焦节点、查看源码、收藏/取消收藏、AI 解释、按节点类型派生的 Analysis 项
- 菜单关闭机制对齐 V2 其他浮层：Esc / 点击外部 / 选中菜单项后关闭

## 非目标

- 不涉及 G6 / _legacy/ 任何代码（"G6 永远静态保留"硬约束）
- 不为右键菜单做"复制 qname / 导出节点"等次要操作（YAGNI，留到真有人提需求再加）
- 不改造 React Flow 的 onPaneContextMenu（背景右键）；本次只处理节点右键

## 输入输出

- 输入：用户在画布上对一个业务节点（custom 节点类型）按下右键
- 输出：在屏幕坐标 (clientX, clientY) 处弹出菜单浮层，菜单项触发对应行为；菜单条目按节点类型动态过滤

## 影响范围

- 新增：`_v2/components/NodeContextMenu.tsx`
- 改造：`_v2/components/V2GraphView.tsx`（新增 `onNodeContextMenu` prop 并接入 ReactFlow）
- 改造：`_v2/V2GraphPage.tsx`（新增 state、handler、JSX 渲染、Esc 关闭优先级）
- 不影响：_legacy/ 任何文件、page.tsx 调度层、其他 V2 组件

## 约束条件

- 禁止跨进入 _legacy/
- 菜单必须 fixed 定位在 viewport 坐标，不能被任何祖先容器 clip
- 菜单必须在右键点击节点的同时，触发节点选中（让侧栏同步展示该节点详情，且 contextMenuNode 与 sidebar detail 一致）

## 风险点

- React Flow 的 `onNodeContextMenu` 触发条件：在 ReactFlow 内部用 native contextmenu event，需要在容器层 preventDefault 阻止浏览器默认菜单
- 菜单显示在边界附近时可能跑出视口 —— 简单 clamp 即可
- 与现有 Esc 关闭链冲突：当前已有 keyboardHelp / codeViewer / analysisPanel / pathFinder / bookmarkPanel / explainPanel，contextMenu 必须排在最前（它最临时）

## 验收标准

- 在 V2 模式下，layer detail 视图中右键一个业务节点，弹出菜单
- 菜单 header 显示节点 type + label
- 菜单包含：Focus / Toggle bookmark / AI Explain / 按类型派生的 Analysis 项；若节点有 file_path 则额外显示 View source
- 点击任意菜单项执行对应行为后菜单关闭
- Esc 优先关闭右键菜单（而不是其他面板）
- 浏览器原生右键菜单不会弹出（被 preventDefault）
- build pass，dev 服务下用 headless chromium 右键节点能看到菜单（症状级证据）
