# 02 现状分析

## 1. 当前实现

- 前端:
  - `CardsDomainGraphCanvas` 从 `CardsGraphModel` 构建 overview/detail domain slice。
  - `cardsUaGraphTypes.ts` / `cardsUaGraphGuards.ts` 已定义 `domain/flow/step` 合同。
  - `CardsGraphView` 在 `graphViewMode === 'domain'` 时渲染 Domain canvas。
  - `CardsGraphView` 的 PathFinder 对 Domain mode 调用 `buildUnsupportedPathSource`。
  - `CardsGraphPage` 只 optional fetch KnowledgeGraph。
- 后端:
  - 已有 `/projects/:id/graph/knowledge`。
  - 没有 `/projects/:id/graph/domain`。
  - `GetProjectKnowledgeFacts` 可提供 package/file/symbol/edge 基础事实。
  - Lexicon terms 有 `Domain` 字段，可作为领域命名/补充信号。

## 2. 问题根因

Domain 模式只有前端投影，没有和 UA 原生数据源一样的后端 read model。结果是:

- Domain mode 没有 native source status。
- PathFinder 无法复用 Domain graph。
- 导出和后续 Tour/高亮无法统一以 native domain data 为基础。

## 3. 可用基础

- KnowledgeGraph 的 API、fetch、guard、adapter、source badge 模式可复用。
- Existing Domain canvas 使用 ReactFlow + ELK，适合承接 native domain nodes/edges。
- UA graph contract 已包含 domain node/edge vocab:
  - Nodes: `domain`, `flow`, `step`
  - Edges: `contains_flow`, `flow_step`, `cross_domain`

## 4. 待 explorer 补充

- 前端: 最小接入点、哪些测试应更新。
- 后端: DomainGraph DTO 和数据源组合建议。
