# 03 方案设计

## 候选方案

### 方案 A：把 native Knowledge node 映射成 CardsSelection

- 优点：复用现有 InfoPanel。
- 缺点：语义不匹配，会污染结构图模型。

### 方案 B：新增 Knowledge 专用详情 panel

- 优点：边界清晰，符合 UA `article/source/claim/topic/entity` 语义。
- 缺点：需要新增少量 UI。

### 方案 C：只在卡片上显示更多文本

- 优点：改动最少。
- 缺点：无法承载 path/excerpt/metadata，画布会变乱。

## 最终方案

采用方案 B。

## 数据结构

扩展 `CardsKnowledgeNode`：

- `meta?: Record<string, unknown>`
- `tags?: string[]`

adapter 保留：

- `knowledgeMeta`
- `tags`
- `detail` 优先级：`content -> excerpt -> summary -> tags`

## UI 设计

新增 `CardsKnowledgeInfoPanel`：

- 标题：node label。
- 副标题：kind / subtitle。
- 指标：degree / inDegree / outDegree。
- metadata：
  - `assetKind`
  - `path`
  - `category`
  - `sourceKind`
  - `locale`
- 文本：detail 和 excerpt。

`CardsSidebar` 新增可选参数 `knowledgeSelection`。当 `currentTab === 'info'` 且没有结构 `selection` 但存在 `knowledgeSelection` 时，显示 `CardsKnowledgeInfoPanel`。

`CardsGraphView` 在 `graphViewMode === 'knowledge'` 时，从 `knowledgeGraph.nodeById.get(selectedNodeId)` 得到 `knowledgeSelection`。

## 验证方案

- 单元测试：
  - adapter 保留 metadata/excerpt。
  - panel 渲染 path/excerpt。
- 前端测试：
  - `cd web/app && npm test -- ...`
- 真实冒烟：
  - 打开 Cards Knowledge。
  - 点击 Profile Card 或 Space article。
  - sidebar 展示详情。
  - console error 为 0。

## 回滚

revert 本任务 commit。

## 高风险附加说明

- 风险评估：前端展示层变更，不涉及 DB/API。
- 回滚方案：revert commit。
- 灰度建议：观察 Cards 页面 console error 和用户点击 Knowledge 节点行为。
- 监控观察点：sidebar 是否异常、Knowledge 模式切换是否正常。
