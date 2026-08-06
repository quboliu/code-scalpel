# 现状分析

## UA 实现

参考文件：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/NodeInfo.tsx`

UA `NodeInfo` 的核心结构：

- 无选中节点时显示选择提示。
- 有选中节点时显示最近节点历史、类型/复杂度 badge、标题、摘要、focus/unfocus 按钮。
- 有源码信息时显示 file path、line range 和 `Open Code`。
- 有 `languageNotes`、`tags`、knowledge/domain meta 时展示专属详情。
- 对 file 的 `contains` child nodes 单独展示。
- 对其他连接按方向展示关系标签、箭头和另一端节点。

## 本地实现

参考文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsSelectionInfoPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsRelationshipPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSidebar.tsx`

本地已有能力：

- `InfoPanel` 按 layer / package / file / symbol 分支展示。
- `NodeIdentityCard` 已展示 type、complexity、标题、摘要、路径和统计。
- `CardsRelationshipPanel` 已展示一跳关系、方向、路径说明和实体路径。
- 文件和符号详情已有 `Open code`。
- `CardsNavigationHistoryStrip` 已在侧栏 info tab 顶部展示历史返回。

## 差距

- 文件/包/层的子项列表是普通 list，缺少 UA `child nodes within this file` 语义化分组和摘要。
- 符号详情没有把行号范围作为源码定位一等信息展示。
- 连接说明已有，但与 UA 的方向/另一端节点呈现还不够集中，重复在 `RelationshipPanel` 与入边/出边 list 中分散。
- `NodeIdentityCard` 没有直接支持“焦点/选中中心”的操作按钮；本地目前是画布选中高亮，不是 UA `focusNode` store。
- 测试覆盖主要在模型、筛选、导出等工具层，缺少 InfoPanel 组件级回归测试。

## 关键约束

- 本地 `CardsSelection` 是 package/file/symbol/layer 类型，不能直接使用 UA `GraphNode`。
- 本地关系里有 aggregated / portal 端点，需要保持可点击端点解析逻辑。
- 侧栏已经承载 tabs、Learn、Deep Dive、Trail，InfoPanel 改造不能扩大到整套布局重写。
