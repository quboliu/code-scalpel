# 02 现状分析

## 当前 producer

- `pkg/api/graph/knowledge_graph.go`:
  - 鉴权后调用 `s.neo4jClient.GetProjectKnowledgeFacts`。
  - 将 `neo4j.GraphData` 适配为 `GraphResponse`。
  - 调用 `BuildCardsUaKnowledgeGraph` 输出 UA graph。
- `pkg/graph/neo4j/knowledge_facts.go`:
  - 读取稳定 `n.id`。
  - 节点上限默认 2000。
  - 边从已选节点 ID 出发，跳过 CFG / self-loop / dangling。
- `pkg/api/graph/knowledge_graph_builder.go`:
  - 目前只从 `GraphResponse` 派生 `article/entity/topic`。
  - `claim/source` 基本未使用。

## 可用语义资产

### Lexicon

- 模型：`internal/models/lexicon_term.go`。
- 关键字段：`EntryKind`、`Scope`、`ScopeRef`、`Term`、`Category`、`Definition`、`Usage`、`Aliases`、`Domain`、`Evidence`。
- `EntryKind=concept` 可映射为 UA `topic`。
- `EntryKind=symbol` 可映射为 UA `entity`。
- `Aliases` 是 JSON string array。
- `Evidence` 是 JSON array，元素包含 `source`、`node_id`、`file`、`start_line`、`end_line`、`anchor`。
- live 数据现状：项目 `971fb8c1-fad7-4a8a-b181-33132db7f064` 的 `lexicon_terms` 共 1970 条，但全部属于最新 failed run `01d1c0cd-15f4-478f-bf5f-0ec38aff3abb`；最新 succeeded run `f81b7ab4-42f8-4e97-a7ec-bbd2729f53c4` 没有对应 term rows。
- 因此 producer 不能只按 latest succeeded run 取 term；需要 succeeded 优先，若该版本查不到 term，则回退到项目最新已落库 term。

### Graph Insights

- 模型：`internal/models/graph_insight_snapshot.go`。
- `Payload` 是 JSON 字符串。
- 可能包含 hotspots、cross-package calls、cyclic packages 等，可映射为 UA `claim`。
- `pkg/api/graph` 内已有 `loadInsightSnapshot`，可直接读取 `GraphInsightsResponse`。
- Insights 的 `summary` 更适合作为 UA `source`，具体热点、跨包调用、环依赖才是 `claim`。

## 并行调研结论

- `James`：Lexicon 应在 graph service 内直接读 `models.LexiconTerm` 或复用 `lexicon.Store`，不要绕到 artifact HTTP API；concept -> `topic`，symbol -> `entity`；证据边只连向已存在节点。
- `Einstein`：Graph Insights 第一轮应接 `GraphInsightsResponse`，把具体发现映射为 `claim`；summary 作为 `source`；Profile Card / Space 文档留到下一轮，避免本轮解析生成式 markdown 引入新的去重和幻觉防护问题。

## 当前风险

- Lexicon symbol 数量较大，第一轮必须限量。
- Graph Insights 和 Lexicon 的版本可能短暂不一致，必须 fail-soft，不能让 Cards Knowledge 整体失败。
- Evidence 指向的节点可能不在 2000 个 Neo4j facts 截断结果内，合并时必须过滤 dangling edge。
