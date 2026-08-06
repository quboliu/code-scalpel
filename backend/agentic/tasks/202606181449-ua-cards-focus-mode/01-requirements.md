# 需求分析

## 背景

Understand Anything 原生 dashboard 提供 Focus mode：在节点详情里点击 Focus 后，结构图只显示该节点和一跳邻居，并在画布上显示“Showing neighborhood”的退出入口。当前 Cards 视图已有选中节点后的一跳高亮和 dim，但没有真正的邻域隔离。

## 目标

- 在 Cards 结构视图中补齐 UA 风格 Focus mode。
- 在右侧信息面板的节点身份卡附近提供 Focus/Unfocus 按钮。
- Focus 生效时，画布节点和边收窄到当前节点 + 一跳邻居。
- 画布显示可退出的 focus 浮层。
- 保持现有搜索、筛选、路径查找、导览、领域模式不退化。

## 非目标

- 本任务不对领域模式做 focus 隔离。
- 本任务不改变底层图谱关系计算。
- 本任务不调整原地图视图。

## 用户故事

- 作为用户，我选中一个复杂节点后，可以点击“聚焦”，只看它的一跳上下文。
- 作为用户，我可以通过信息面板或画布浮层取消聚焦，回到当前结构视图。
- 作为用户，我仍然可以在 focus 模式下看到当前节点和可见一跳关系，不被无关节点干扰。

## 输入输出

- 输入：`selectedNodeId`、当前结构 slice 的可见节点、当前可见边。
- 输出：`focusedNodeId`、focus 后的节点/边子图、focus 退出 UI。

## 影响范围

- `CardsGraphView`
- `CardsGraphCanvas`
- `CardsSidebar`
- `CardsSelectionInfoPanel`
- `cardsVisibleGraph`
- locale 和 CSS

## 约束

- Focus 必须在已有筛选之后执行；被筛选掉的节点不应因 focus 被强行带回。
- Focus 节点不在当前可见节点集合内时，应自动清空 focus。
- Path Finder 候选节点应跟随 focus 后的可见节点，避免在当前视图外找路径。

## 风险

- Focus 和搜索 dim、高亮、路径高亮叠加后可能产生 UI 状态冲突。
- Focus 后节点数过少时，自动 fit view 需要保持可用。
- InfoPanel 增加按钮不能挤压标题导致布局溢出。

## 验收

- 单测覆盖一跳邻域过滤。
- 真实浏览器验证：选中节点后点击 Focus，画布节点数减少，focus 浮层出现；点击浮层后恢复。
- 构建、部署、console error 验证通过。
