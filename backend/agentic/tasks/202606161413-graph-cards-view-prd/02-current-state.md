# 02 现状分析

## 文档信息

- Task ID: 202606161413-graph-cards-view-prd
- 需求标题: UA 风格 cards 图谱视图 PRD
- 日期: 2026-06-16
- 负责人: Codex

## 1. 当前实现位置

- `/codesets/[id]/graph` 当前是 graph 主入口，默认加载 MapLibre 真地图视图。
- `/codesets/[id]/graph/map` 也直接加载 MapLibre 视图。
- 当前主入口保留 `engine=rf` 和 `engine=g6` 隐藏逃生口，分别对应 React Flow `_v2` 和 legacy G6。
- `_v2` 已经有 React Flow、卡片、侧栏、PathFinder、Bookmark、Explain 等可复用经验，但其内部已经用 `view=layer` 表达分组模式；未来正式 `view=cards` 不能继续复用顶层 `view` 表达内部 package/layer。
- MapLibre 视图已有 GeoJSON 数据加载、图层、点击选择、关系信息框、文件详情、文件图、map insight 等能力。

## 2. 当前可复用能力

- MapLibre 路径已提供稳定地图入口和 GeoJSON 消费模式。
- `_v2` 路径已有 React Flow 组件、卡片化节点、搜索/书签/PathFinder/说明面板等交互雏形。
- 前端 API 已有 graph、communities、fileGraph、mapInsight、bookmarks、analysis.callPath、explainStream 等接口封装。
- `GraphInfoPanel` 已承担文件内容、文件图和 map insight 的阅读面，适合继续演进为 Relationship Info Panel。
- 领域模型已通过 ADR 0024/0026/0027 确认：同一关系事实源、RelationshipPath、Package Island、View Projection、In-Card Reveal、File Card。

## 3. 当前缺口

- 还没有正式 `view=cards` 入口。
- 还没有 cards 视图的数据适配层，能够从现有图谱事实源生成 Package Island、File Card 和投影输入。
- 还没有确定性的 cards View Projection 模块。
- 还没有 Package Island 检测与解释输出。
- 还没有 File Card 默认信息密度边界的 UI 实现。
- 还没有 In-Card Reveal 的交互与 LOD 实现。
- 还没有 cards 视图与 Relationship Info Panel 的统一联动。
- 还没有针对 cards 视图的单元测试、集成测试和真实前端冒烟。

## 4. 影响上下游

- 前端路由：需要正式识别 `view=map|cards`。
- 前端 graph 视图：需要新增 cards renderer 和 view projection。
- 后端/数据层：可能需要新增或扩展图谱地图产物，提供语义世界坐标、关系邻域证据、包岛归属和解释摘要。
- 信息框：需要支持 package island、file card、symbol 的统一阅读面。
- 测试：需要覆盖投影确定性、包岛检测、视图切换和交互冒烟。

## 5. 结论

当前具备可复用基础，但 cards 视图不能简单复制 `_v2`。它必须以现有 graph map 的语义事实源为基础，通过新的 cards View Projection 和信息架构实现。
