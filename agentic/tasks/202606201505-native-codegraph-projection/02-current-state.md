# 02 现状分析：native CodeGraph 取数管道

## 任务
- Task ID: 202606201505-native-codegraph-projection
- 标题: native CodeGraph 专属 Code Display Projection 读模型重设计
- 关联: UA Cards 全量对标（202606192243）的 native 质量对账主线

## 当前实现位置与调用链

- 入口：`pkg/api/graph/code_graph.go:57` `Service.GetCardsUaCodeGraph`
- 取数：`code_graph.go:70` 调 `getCardsUaKnowledgeBaseGraph(ctx, projectID, version)` —— **复用 KnowledgeGraph 的取数**
- 底层 Cypher：`pkg/graph/neo4j/knowledge_facts.go`
  - 节点 `queryProjectKnowledgeFactNodes`（:104）：`ORDER BY typeOrder ASC LIMIT $maxNodes`，typeOrder：Module=0 Package=1 File=2 Class=3 Struct=4 Interface=5 Enum=6 NamedType=7 TypeAlias=8 **Function=9 Method=10** Field=11 ...
  - 边 `queryProjectKnowledgeFactEdges`（:175）：只取 `b.id IN $nodeIds`（两端都在已选节点集）的边
- 节点上限：`knowledge_graph.go:18` `cardsUaKnowledgeMaxNodes=2000`；`knowledge_facts.go:11` 默认 `defaultKnowledgeFactsMaxNodes`、硬上限 `maxKnowledgeFactsMaxNodes=5000`
- builder：`code_graph_builder.go` `BuildCardsUaCodeGraph` 把取来的 graph 转成 UA CodeGraph
- 前端：`cardsUaCodeAdapter.ts` 投射成中性结构 IR → `cardsModel.ts` `buildUaCardsModel` 建全量模型

## 已知问题（只读审计 + curl 实测 dogfood 验证）

| 指标 | Native | GeoJSON | |
|---|---|---|---|
| File | 483 | 483 | 对等 |
| Symbol | 1324 | 6284 | |
| -- Function | **36** | 1629 | 45x 少 |
| -- Method | **0** | 2283 | ∞ 少 |
| 关系 | **221** | 3180 | |
| -- CALLS | **0** | 1597 | ∞ 少 |
| -- RETURNS | **0** | 1373 | ∞ 少 |
| package 颜色 | 1 种 | 93 种 | |

native 结构图**只有类型骨架、几乎无函数、零方法、零调用** —— 看不出"谁调用谁"。

## 根因

1. **共用知识取数的类型偏置**：`/graph/code` 复用 `getCardsUaKnowledgeBaseGraph`，其 Cypher `ORDER BY typeOrder ASC LIMIT 2000` 把类型定义排在函数之前，2000 上限在排到 Function(9) 前被 Struct/Interface/NamedType/TypeAlias 填满 → 只挤进 36 函数、0 方法。
2. **边的诱导子图**：边查询要求两端都在已选节点集；函数没进集合 → CALLS（函数↔函数）一条都查不出。
3. **三视图共用一条取数**：knowledge（`knowledge_graph.go`）、code（`code_graph.go:70`）、domain（`domain_graph.go:67`）共用 `getCardsUaKnowledgeBaseGraph`。对 knowledge（概念地图，类型为王）正确；对 code/domain 继承了错误偏置。

## 上游对照（地图路怎么做对的）

地图路**不是**全量下发，而是 **display projection**：`pkg/graph/neo4j/symbols.go` 的 `ReadProjectSymbols`（:35，房间级符号：有 file/start_line）+ `ReadProjectRelEdges`（:110，少量内部关系），且 `map_geojson.go:153` 有服务端 body cache + ETag + gzip。native `/graph/code` 当前**无等价缓存/压缩**，只借了 knowledge base cache。

## 前端规模真相（纠正一个错误假设）

`buildUaCardsModel`（`cardsModel.ts:222`）会先解析**全量** symbols/relations/nodeToSelection/neighbors + 为每 layer/package 建 slice 和布局。`SYMBOL_RENDER_LIMIT=1400`（:187）只是**符号显示上限**，**不是**建模/内存/传输预算。所以"fetch 取完整、render 控规模"站不住 —— fetch 必须自带预算。

## 影响上下游
- 后端 `pkg/api/graph`（code_graph 取数 + builder）、`pkg/graph/neo4j`（reader）。
- 前端 cards adapter + 中性结构合同 + buildUaCardsModel。
- 不动 knowledge / domain 的共用取数语义（knowledge 对它正确；domain 同类问题为独立 follow-up）。
