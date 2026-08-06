# 现状分析

## 当前状态

- `CardsGraphView` 持有 `diffOverlay`。
- `CardsHeader` 和 `CardsExportMenu` 已能使用 `diffOverlay`。
- `ProjectOverviewPanel` 是无选中节点时右侧信息区的主要入口，但目前没有 diff 相关信息。

## 缺口

- 用户看到图上高亮后，右侧面板没有解释 changed / affected 的数量和来源。
- Diff Analysis 只能通过导出菜单查看，页面内没有摘要。
