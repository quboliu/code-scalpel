# 01 需求分析 — native CodeGraph 补回继承/重写类边

- task-id：`202606202145-native-inheritance-edges`
- 级别：A（多文件功能修复，跨后端 reader/builder + 前端合同）

## 背景

UA Cards 的 native CodeGraph（`GET /projects/:id/graph/code`）在渲染"代码结构图"时
**丢弃了继承（EXTENDS）与方法重写（OVERRIDES）类边**。NQ-2 审计在 runtime 已确认根因：

- `pkg/graph/neo4j/symbols.go` 的 `ReadProjectRelEdges` 的 Cypher 边白名单只收
  `['CALLS','RETURNS','IMPLEMENTS','EMBEDS']`。
- 但统一 IR 词表约 30 种边，分析器实际产出且已持久化到 Neo4j 的还有：`EXTENDS`
  （javajdt / rustanalyzer）、`OVERRIDES`（javajdt）、`REFERENCES` / `INSTANTIATES`
  （javajdt）、`READS` / `WRITES`（golang / javajdt）等。
- runtime 实证：java 项目打 `GET /graph`（旧 knowledge graph 端点，非 `/graph/code`）
  返回 `EXTENDS:8, OVERRIDES:5`，与 CALLS/RETURNS 并存——证明这些边真实存在于库里，只是
  native CodeGraph 的 reader 把它们过滤掉了。

后果：Java / Rust / C++（以及 TS class extends）的类/trait 继承、方法重写在 native
CodeGraph 里**完全不可见**。前端 builder（`cardsUaCodeEdgeType`）其实早已有
`extends` / `inherits` 的映射分支，但因为 reader 从不产出这些边，那段是**死代码**。

## 目标

1. 让 native CodeGraph 真实呈现继承与重写关系：reader 收 `EXTENDS`、`OVERRIDES`。
2. builder 把 `EXTENDS` 映射为既有展示边 `inherits`、`OVERRIDES` 映射为 `overrides`，
   激活死代码路径。
3. 诊断（available / returned）如实纳入新边类型，保持"诊断诚实"。
4. 前端中性合同允许 `overrides` 边类型通过（`inherits` 已在白名单内）。

## 非目标

- **不**收 `REFERENCES` / `READS` / `WRITES`：量大、信噪比低（类型引用、字段读写），
  且不属于"继承/重写"这一明确缺口；默认不纳入（理由见 03，可后续按同一机制扩展）。
- **不**收 `INSTANTIATES`：仅 javajdt 产出、`new Foo()` 量中等、亦非继承/重写语义，本次不纳入。
- 不动 Map 的渲染逻辑（Map 复用同一 reader，会被动获得继承/重写道路，属预期增益，见 02 影响面）。
- 不动 builder 的 `:309-344` 分组段（`buildCardsUaPackageGroups`，属另一 agent 地盘）。
- 不部署、不跑 docker compose；live 对账由 host 部署后执行。

## 用户故事

- 作为查看 Java/Rust 项目代码结构图的用户，我希望在 native CodeGraph 里看到"子类
  → 父类"的继承连线和"重写方法 → 被重写方法"的连线，从而理解类型层级，而不是只看到调用。
- 作为维护者，我希望诊断面板里继承/重写边的 available/returned 计数与图里实际边数一致，
  不出现"图里有边但 totals 不计"的不一致。

## 输入输出

- 输入：Neo4j 中已持久化的 `EXTENDS` / `OVERRIDES` 关系（端点为房间级符号）。
- 输出：`GET /graph/code` 响应的 `edges[]` 多出 `type:"inherits"` / `type:"overrides"`
  的符号↔符号边；`diagnostics.totals.edges` 多出 `extends` / `overrides` 的计数。

## 影响范围

- 后端：`pkg/graph/neo4j/symbols.go`（reader 白名单）、
  `pkg/graph/neo4j/code_display_projection.go`（edgeTotals 列表——诊断真相源）、
  `pkg/api/graph/code_graph_builder.go`（edge-type 映射段 + 权重段）。
- 前端：`web/app/.../cards/lib/cardsUaGraphTypes.ts`（`CARDS_UA_CODE_EDGE_TYPES` 加 `overrides`）。
- 被动受益：Map GeoJSON（`map_geojson.go` 复用同一 reader）会增加继承/重写道路。
- 测试：Go 单测（projection + builder）+ 前端 vitest（adapter 合同）。

## 约束

- 根因修复，不丢功能、不糊弄、不优雅降级。
- 不许回归既有 4 类边（CALLS / RETURNS / IMPLEMENTS / EMBEDS）。
- 不跑绿测试不许称完成；证据靠 go test + vitest 真实输出。
- 文档新加坡中文。

## 风险

- 共享 reader 改动波及 Map：需确认 Map 对 relType 是透传（无按类型的硬编码 switch），
  否则可能渲染异常。（02 已验证为透传，低风险。）
- 前端白名单是"全图否决"门禁：若 builder 产出的 edge type 不在
  `CARDS_UA_CODE_EDGE_TYPES`，整张 native 图会被判废回退 GeoJSON。故 `overrides`
  必须同步进白名单，且前后端同一分支同时部署。

## 验收

- go：构造带 EXTENDS/OVERRIDES 的 fixture，断言 projection 收边 + 计数、builder
  映射为 inherits/overrides、诊断计数；既有 4 类边不回归。
- 前端：vitest 断言含 inherits/overrides 边的 native 图被合同接受且 relType 正确透传。
- `go build ./...` + `go test ./pkg/graph/neo4j/... ./pkg/api/graph/...` 全绿；
  `npm test -- ua-cards` 全绿。
- live 对账（host 部署后）：java / rust 的 `GET /graph/code` 出现 inherits/overrides 边。
