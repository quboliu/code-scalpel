# 05 交付总结与闭环

## 任务目标

修复 UA Cards native CodeGraph（`GET /graph/code`）丢弃继承（EXTENDS）/ 方法重写（OVERRIDES）
类边的根因，让 Java/Rust/C++（及 TS class extends）的类型层级与方法重写在结构图中可见。

## 根因

`pkg/graph/neo4j/symbols.go` 的 `ReadProjectRelEdges` Cypher 边白名单只收
`['CALLS','RETURNS','IMPLEMENTS','EMBEDS']`，把分析器已产出并持久化的 `EXTENDS`/`OVERRIDES`
关系在读取层就过滤掉了。连带 `code_display_projection.go` 的 `edgeTotals` 枚举、以及前端
`CARDS_UA_CODE_EDGE_TYPES` 白名单也只认旧 4 类，使 builder 早已写好的 `inherits` 映射分支成了死代码。

## 各分析器实际产出的边类型（调研结论）

- `EXTENDS`：javajdt（class/interface extends）、rustanalyzer（trait/impl）。
- `OVERRIDES`：javajdt（method override）。
- `REFERENCES`、`INSTANTIATES`：javajdt。
- `READS`、`WRITES`：golang、javajdt。
- 持久化串由 `ircontract.RelationName(enum)` = `TrimPrefix("EDGE_TYPE_")` 得出，与 Neo4j
  `type(r)` 串一致；`knowledge_facts.go` 的 `knowledgeFactRelTypes` 已列全这些串（旁证真实存在）。

## 收了哪些 / 为何

- **收 EXTENDS + OVERRIDES**：正是"继承/重写不可见"这一 bug 的语义核心，量级低、信噪比高。
- **不收 REFERENCES / READS / WRITES**：量大、噪音高（类型引用、字段读写），且非继承/重写语义。
- **不收 INSTANTIATES**：单引擎、`new Foo()` 量中等、非继承/重写语义。
- 三层机制（reader 白名单 / projection edgeTotals / builder 映射）已成可扩展模板，将来要扩边各加一项即可。

## 改了什么

1. `symbols.go`：reader 白名单加 `'EXTENDS','OVERRIDES'`（根因点）。
2. `code_display_projection.go`：`edgeTotals` 枚举加 `"EXTENDS","OVERRIDES"`，诊断 totals 如实计数。
3. `code_graph_builder.go`：`cardsUaCodeEdgeType` 加 `overrides` 分支（EXTENDS→`inherits` 既有死代码被激活）；
   `weightForCodeRelType` 给 EXTENDS=0.85 / OVERRIDES=0.75 显式权重。
4. `cardsUaGraphTypes.ts`：`CARDS_UA_CODE_EDGE_TYPES` 加 `'overrides'`（`inherits` 已在，EXTENDS 前端零改）。
   adapter / model / 诊断解析经核验为透传/任意 key，无需改。
5. 三处新增测试（projection / builder / 前端 adapter）。

展示映射：`EXTENDS → "inherits"`（复用既有词汇）、`OVERRIDES → "overrides"`（新增，保留方法重写与
类继承的语义区分，不折叠不糊弄）。

## 验证结果（详见 04）

- `go build ./...` / `go vet` → 0；`go test ./pkg/graph/neo4j/... ./pkg/api/graph/...` → 全 ok（含 2 新测）。
- `npm test -- ua-cards` → 59 文件 / 281 测试全绿（含 1 新测）。
- tsc：改动的前端文件零错误；既有 4 处 tsc 错误属未改动文件的既存漂移，与本任务无关。
- 不回归既有 4 类边：单测断言 + 全量既有测试通过。

## 跨端影响（已分析，非回归）

`ReadProjectRelEdges` 亦被 `map_geojson.go` 复用。Map 对 relType 纯透传（无按类型 switch），
故 Map 会被动新增"类→类 / 方法→方法"道路——与 reader 文档"让点任何节点都有邻域"的设计意图一致，
属预期增益。继承/重写边量远小于 CALLS（java 实证仅 8/5），性能无忧。

## host 应跑的 live 对账（部署后）

前后端须**同一分支同时部署**（前端白名单是"全图否决"门禁，`overrides` 必须随后端同步上线；
前端 Docker 重打包内联 TS）。部署后：

1. **java 项目**：`GET /projects/<java-id>/graph/code`
   - 断言 `edges[]` 出现 `type:"inherits"` 与 `type:"overrides"`；
   - 断言 `diagnostics.totals.edges` 出现 `extends` / `overrides` 计数，且与图中边数自洽；
   - baseline 参照：同项目旧 `GET /graph` 曾报 `EXTENDS:8, OVERRIDES:5`。
2. **rust 项目**：`GET /graph/code` 断言出现 `type:"inherits"`（rustanalyzer 的 EXTENDS）。
3. **回归**：确认 CALLS/RETURNS/IMPLEMENTS/EMBEDS 仍在；native 图未回退 GeoJSON（前端合同接受）。
4. **Map**：`GET /graph` 观察 z3 楼内出现继承/重写道路（relType=EXTENDS/OVERRIDES）。
   （只读 curl 取 token 走 shell env，不 echo/落盘。）

## 闭环结论

- 已闭环（代码侧）：根因修复 + 三层贯通 + 前端合同放行 + 三处测试全绿。
- 待 host 执行：上述 live 对账（worktree 不部署，按纪律由 host 完成）。
