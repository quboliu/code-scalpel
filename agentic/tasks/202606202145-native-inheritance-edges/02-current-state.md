# 02 现状分析 — native CodeGraph 边管线

## 数据管线（端到端）

```
分析器(javajdt/rustanalyzer/golang) 产 IR Edge(EdgeType_EDGE_TYPE_EXTENDS / _OVERRIDES)
  → writer 持久化为 Neo4j 关系，类型串 = RelationName(enum) = TrimPrefix("EDGE_TYPE_") = "EXTENDS"/"OVERRIDES"
  → ReadProjectRelEdges 读：Cypher `type(r) IN ['CALLS','RETURNS','IMPLEMENTS','EMBEDS']` ← 根因，过滤掉 EXTENDS/OVERRIDES
  → assembleCodeDisplayProjection：edgeTotals 循环也只枚举 4 类 ← 第二处硬编码
  → BuildCardsUaCodeGraph → buildCardsUaCodeEdges → cardsUaCodeEdgeType 映射展示类型
  → 前端 parseCardsUaCodeGraph 用 CARDS_UA_CODE_EDGE_TYPES 白名单校验（全图否决门禁）
  → cardsUaCodeAdapter 投影成 relEdge（relType 透传）→ cardsModel 渲染
```

## 关键证据点

### 1. enum → Neo4j 串映射（已确认）
- `pkg/ircontract/edge_naming.go:15 RelationName()`：`strings.TrimPrefix(EdgeType_name[...], "EDGE_TYPE_")`。
  故 `EDGE_TYPE_EXTENDS → "EXTENDS"`、`EDGE_TYPE_OVERRIDES → "OVERRIDES"`。
- writer（`pkg/graph/neo4j/writer.go`）按此串写库。
- `pkg/graph/neo4j/knowledge_facts.go:33 knowledgeFactRelTypes` 已列全
  `EXTENDS / OVERRIDES / REFERENCES / READS / WRITES / INSTANTIATES`——证明这些是真实持久化的串，
  且旧 knowledge 端点已在用（与 runtime `EXTENDS:8,OVERRIDES:5` 实证一致）。

### 2. 根因白名单（reader）
- `pkg/graph/neo4j/symbols.go:118`：
  `WHERE type(r) IN ['CALLS', 'RETURNS', 'IMPLEMENTS', 'EMBEDS']`。
  端点过滤已排除 File/Field/Parameter/Result/Deleted、要求两端有 file、`a.id <> b.id`。
  继承/重写边端点（Class→Class、Method→Method）满足端点过滤，只被类型白名单卡死。

### 3. 第二处硬编码（诊断真相源）
- `pkg/graph/neo4j/code_display_projection.go:545-548`：
  ```go
  for _, relType := range []string{"CALLS", "RETURNS", "IMPLEMENTS", "EMBEDS"} {
      edgeTotals[relType] = ...
  }
  ```
  `edgeAvailable` / `edgeReturned` 是按 `strings.ToUpper(RelType)` 计数的通用 map（line 440、507），
  本就会统计 EXTENDS/OVERRIDES；但只有进了这个枚举列表的 key 才会写进 `EdgeTotals`。
  → 即使 reader 放行，若不扩这个列表，诊断 totals 不会出现继承/重写边 → 图里有边但 totals 不计 = 诊断不诚实。
- `RelationEdges`（`relationsReturned`，line 497-509）**不按类型过滤**，只要两端 selected 即收。
  故 reader 一放行，继承/重写边自动流入 `RelationEdges` → builder → 响应 edges。

### 4. builder edge-type 映射段（死代码所在）
- `pkg/api/graph/code_graph_builder.go:554 cardsUaCodeEdgeType`：
  - `case "extends", "inherits", "inherit": return "inherits"` ← EXTENDS 走这里（normalizeRelType 小写化），
    但因 reader 不产 EXTENDS，此分支当前是**死代码**。
  - **无** `overrides` 分支 → OVERRIDES 当前会落 `default → "related"`。
- `normalizeRelType`（`knowledge_graph_builder.go:204`）= `lower(trim(replace("-","_")))`：
  `"EXTENDS"→"extends"`、`"OVERRIDES"→"overrides"`。
- `weightForCodeRelType`（:535）：CALLS/IMPLEMENTS/EMBEDS/RETURNS 有显式权重，其余 default 0.5。
  EXTENDS/OVERRIDES 当前会落 0.5（与 RETURNS/EMBEDS 同级），缺显式语义权重。
- builder 的诊断段 `buildCardsUaCodeDiagnostics`（:273-302）是**通用**的：
  `for relType, c := range projection.EdgeTotals { edges[strings.ToLower(relType)] = ... }`。
  → 一旦 projection 的 EdgeTotals 含 EXTENDS/OVERRIDES，builder 诊断自动产出
  `extends` / `overrides` 计数，builder 诊断段本身**无需改**。

### 5. 前端合同门禁（全图否决）
- `cardsUaGraphTypes.ts:28 CARDS_UA_CODE_EDGE_TYPES` 含 `inherits / implements / calls / related / ...`，
  **不含** `overrides`（也不含 extends/returns/embeds——后三者后端均折叠到 inherits/related）。
- `cardsUaGraphGuards.ts:220-222`：`value.edges.every(isExpectedEdge)`，任一边 type 不在白名单 → 整图 `parseCardsUaCodeGraph` 返回 null → invalid_graph → 回退 GeoJSON。
  这正是 builder 注释（:551-553）所警告的"out-of-contract edge type 会判废整张 native 图"。
  → 故 `overrides` 必须进白名单；`inherits` 已在，EXTENDS 无需动前端。
- `cardsUaCodeAdapter.ts:232 relEdgeFeature`：`relType: edge.type` 纯透传，仅按 symbol↔symbol 过滤（:133）。
  继承/重写两端是 Class/Method（symbol 角色）→ 会被正常收为 relation。
- `cardsModel.ts`：relType 全程当自由字符串（dedup/聚合/join），**无**按类型的穷举 switch 或颜色表
  → 新增 `overrides` 字符串可被优雅处理，model 无需改。
- `parseDiagnosticsCountMap`（guards:175）接受任意 string key，不校验边类型 → 诊断 key
  `extends`/`overrides` 直接透传，前端诊断解析无需改。

## 共享 reader 的跨端影响（Map）

- `ReadProjectRelEdges` 仅两处调用：
  1. `code_display_projection.go:186`（native CodeGraph，本次目标）。
  2. `map_geojson.go:105`（Map GeoJSON 的 z3 楼内房间道路）。
- Map 消费（`buildRooms` :1320-1334、relEdge 要素 :1468/1538）：relType 纯作 `"relType": e.rel`
  透传属性，无按类型的颜色/样式 switch。
- 结论：reader 放行 EXTENDS/OVERRIDES → Map 会多出"类→类 / 方法→方法"道路。
  这与 reader 文档注释的设计意图一致（"让点任何节点都有邻域可看，不止调用"），属**预期增益非回归**。
  继承/重写边量远小于 CALLS（java 实证仅 8/5），性能无忧。

## 测试落点

- `pkg/graph/neo4j/code_display_projection_test.go`：测 `assembleCodeDisplayProjection`
  （纯函数，可直接喂 RelEdge fixture，断言 RelationEdges + EdgeTotals）。
- `pkg/api/graph/code_graph_test.go`：测 `BuildCardsUaCodeGraph`（断言 edge type 映射 + 诊断）。
- `web/app/src/__tests__/codesets/ua-cards-code-native-adapter.test.ts`：测前端 adapter 合同
  接受 inherits/overrides 边。
- reader 的 Cypher 白名单本身需 Neo4j 才能端到端验证；单测层面以 projection 纯函数为诚实证据，
  Cypher 串改动靠 host live 对账兜底（05 写明）。
