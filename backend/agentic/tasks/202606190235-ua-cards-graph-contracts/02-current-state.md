# 02 现状分析

## 1. 当前实现位置

- Cards graph 相关工具集中在 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/`。
- `cardsDomainGraph.ts` 已定义本地领域视图节点 `CardsDomainNodeKind = 'domain' | 'flow' | 'step'`，并能从 `CardsGraphModel` 派生 React Flow slice。
- `cardsViewTypes.ts` 已在 `CARDS_EDGE_CATEGORY_MAP` 中包含 UA domain 边 `contains_flow` / `flow_step` / `cross_domain`，以及 knowledge 边 `cites` / `contradicts` / `builds_on` / `exemplifies` / `categorized_under` / `authored_by`。
- 目标文件 `cardsUaGraphTypes.ts` 和 `cardsUaGraphGuards.ts` 当前不存在。
- 目标测试文件 `ua-cards-graph-contracts.test.ts` 当前不存在。

## 2. UA 参考实现

实际参考源码在主工作区 ignored 参考目录：

- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/core/src/types.ts`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/core/src/schema.ts`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/core/src/__tests__/domain-types.test.ts`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/agents/article-analyzer.md`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/agents/knowledge-graph-guide.md`

关键发现：

- UA core 的 `GraphNode` 使用统一 `type` 字段，包含 21 个节点类型，其中 domain 为 `domain` / `flow` / `step`，knowledge 为 `article` / `entity` / `topic` / `claim` / `source`。
- UA core 的 `GraphEdge` 使用统一 `type` 字段，domain 边为 `contains_flow` / `flow_step` / `cross_domain`，knowledge 边为 `cites` / `contradicts` / `builds_on` / `exemplifies` / `categorized_under` / `authored_by`。
- UA `domainMeta` 可选字段为 `entities`、`businessRules`、`crossDomainInteractions`、`entryPoint`、`entryType`。
- UA `knowledgeMeta` 可选字段为 `wikilinks`、`backlinks`、`category`、`content`。
- UA core schema 当前 top-level `kind` 只列 `codebase` / `knowledge`，但 domain graph 以同一 `KnowledgeGraph` shape 保存到 `domain-graph.json`；本任务按用户要求在 Cards contract 中显式支持 `domain` kind。

## 3. 当前调用链

本任务新增的 contract 文件还没有被业务调用。现有业务调用链为：

1. `CardsGraphView` 根据当前视图模式渲染结构图或领域画布。
2. `CardsDomainGraphCanvas` 使用 `cardsDomainGraph.ts` 从本地 Cards model 生成 domain/flow/step slice。
3. `cardsVisibleGraph.ts` / `cardsViewTypes.ts` 负责现有 Cards 筛选与边类别映射。

本任务不会接入上述调用链，只提供后续数据接入的独立适配层。

## 4. 已知问题

- 没有 UA 原生 graph 的本地类型入口，后续接入容易在组件层散落 `unknown` / `any` 判断。
- 没有 fail-closed parser，未知 kind/type 目前没有统一拒绝边界。
- 现有 domain 视图类型是 React Flow slice 类型，不等同于 UA graph JSON contract。

## 5. 影响上下游

- 上游: 后续 DomainGraph / KnowledgeGraph loader 或 API adapter 可先调用本任务 helper。
- 下游: 当前 UI 不受影响，因为不会引入业务接线。
- 测试: 新增 contract test 独立运行，不依赖 DOM。

## 6. 结论

可以新增独立类型和 guard 文件。实现必须保持纯函数、无副作用、无 UI 接入，并通过测试证明 unknown input fail closed。
