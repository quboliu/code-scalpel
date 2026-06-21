# 03 方案设计 — native CodeGraph 收 EXTENDS/OVERRIDES

## 收哪些边 / 为何（信噪比取舍）

| IR 边 | 产出分析器 | 语义 | 量级 | 本次决定 | 理由 |
| --- | --- | --- | --- | --- | --- |
| EXTENDS | javajdt, rustanalyzer | 类/接口/trait 继承 | 低 | **收** | 任务核心缺口；映射既有 `inherits`，前端零改 |
| OVERRIDES | javajdt | 方法重写 | 低 | **收** | 任务核心缺口；与继承语义不同，单列 `overrides` |
| REFERENCES | javajdt | 类型/符号引用 | 高 | 不收 | 噪音高、非继承语义；任务默认不收 |
| READS / WRITES | golang, javajdt | 字段/变量读写 | 高 | 不收 | 量最大、噪音最高；任务默认不收 |
| INSTANTIATES | javajdt | `new Foo()` 实例化 | 中 | 不收 | 单引擎、非继承语义，非本次缺口 |

决策：**只收 EXTENDS + OVERRIDES**——精确对齐"继承/重写不可见"这一 bug，最小爆炸半径，
零噪音回归。改动后的三层机制（reader 白名单 / edgeTotals 枚举 / builder 映射）已成可扩展模板，
将来要加边只需各层各加一项。

## 展示边词汇映射

- `EXTENDS → "inherits"`：复用前端既有白名单类型，语义正确（B extends A = B inherits A），前端零改。
  激活 `cardsUaCodeEdgeType` 既有死代码分支 `case "extends","inherits","inherit"`。
- `OVERRIDES → "overrides"`：方法重写与类继承是不同关系，折叠进 inherits 会误导（方法不"继承"而是"重写"），
  折叠进 related 会丢语义。故**新增** `overrides` 展示类型（前端白名单加一项 + builder 加一分支）。
  这是"不丢功能"的诚实选择：保留 override 的独立语义。

不选项：把 OVERRIDES 也映射成 inherits（前端零改）——否决，因为它把"方法重写"伪装成"类继承"，
违反本仓库"不糊弄/诊断诚实"文化。

## 变更点（逐处）

### 后端
1. `pkg/graph/neo4j/symbols.go`
   - `ReadProjectRelEdges` 的 `type(r) IN [...]` 加 `'EXTENDS','OVERRIDES'`。
   - 同步更新 `RelEdge` 结构注释、`ReadProjectRelEdges` 函数注释里的边类型枚举说明。

2. `pkg/graph/neo4j/code_display_projection.go`
   - `assembleCodeDisplayProjection` 的 `edgeTotals` 枚举列表加 `"EXTENDS","OVERRIDES"`，
     使诊断 totals 如实出现这两类边（诊断诚实）。
   - 同步更新文件头注释、`RelationEdges` / `EdgeTotals` 字段注释里的边类型说明。
   - `edgeAvailable` / `edgeReturned` 通用计数无需改（已按 ToUpper(RelType) 统计）。

3. `pkg/api/graph/code_graph_builder.go`（仅 edge-type 映射段 + 权重段，**不碰** :309-344 分组段）
   - `cardsUaCodeEdgeType` 加 `case "overrides","override": return "overrides"`
     （EXTENDS→inherits 既有分支已覆盖，激活即可）。
   - `weightForCodeRelType` 加 `EXTENDS`（0.85，强结构关系，≈ implements）、`OVERRIDES`（0.75）显式权重，
     避免落入 default 0.5"未知边"档。
   - 更新 `buildCardsUaCodeEdges` 文档注释里的边类型枚举（CALLS/.../EXTENDS/OVERRIDES）。
   - `buildCardsUaCodeDiagnostics`（:273-302）**无需改**：它通用迭代 `projection.EdgeTotals`，
     一旦 projection 含 EXTENDS/OVERRIDES 即自动产出 `extends`/`overrides` 计数。
     （任务点名"同步诊断段"已由扩 projection 的 edgeTotals 列表满足——那才是真相源。）

### 前端
4. `web/app/.../cards/lib/cardsUaGraphTypes.ts`
   - `CARDS_UA_CODE_EDGE_TYPES` 加 `'overrides'`（`inherits` 已在）。additive，无破坏。
   - adapter / model / 诊断解析均无需改（02 已逐一验证：透传 + 任意 key）。

## 接口 / 数据结构变更

- 无新增字段、无破坏性结构变更。`edges[].type` 取值集合增补 `inherits`（激活）/`overrides`（新增）；
  `diagnostics.totals.edges` 的 key 集合增补 `extends`/`overrides`。
- 前端 `CardsUaCodeEdgeType` 联合类型增补 `overrides`（自动从常量数组派生）。

## 兼容性 / 前后端部署顺序

- 前端白名单是"全图否决"门禁：后端产出 `overrides` 而前端白名单未更新 → 含 override 的项目整图回退 GeoJSON（比现状差）。
- 缓解：后端 + 前端在**同一分支同一 commit**，由 host 一次性同时部署（前端 Docker 重打包内联 TS）。无分阶段半部署。
- 反向安全：前端先有白名单、后端未产边 → 无 override 边、无害。

## 实施切片（垂直切片）

单一垂直切片（继承/重写边贯通 reader→projection→builder→前端合同），一次实现 + 一次验证。
切片内顺序：reader 白名单 → projection edgeTotals → builder 映射/权重 → 前端白名单 → 测试。

## 回滚

- 纯增量：回退 4 个文件的 diff 即恢复原 4 类边行为。无 schema / 无迁移 / 无数据写入。
- 前端白名单回退 `overrides` 一项即可（但需与后端同步回退，避免门禁不一致）。

## 验证方案

- go 单测（projection）：fixture 含 `EXTENDS`(Class→Class) + `OVERRIDES`(Method→Method) 关系，
  断言进 `RelationEdges`、`EdgeTotals["EXTENDS"]/["OVERRIDES"]` 计数正确、既有 CALLS 不回归。
- go 单测（builder）：projection 喂 EXTENDS/OVERRIDES，断言 `out.Edges` 出现 `type:"inherits"`/`"overrides"`、
  权重在 [0,1]、`diagnostics.totals.edges["extends"]/["overrides"]` 计数正确。
- 前端 vitest：含 inherits + overrides 边的 native 图被 adapter 接受（非 invalid_graph），
  relations 的 relType 为 inherits/overrides。
- `go build ./...` + `go test ./pkg/graph/neo4j/... ./pkg/api/graph/...` + `npm test -- ua-cards` 全绿。
- live 对账（host 部署后）：java/rust 项目 `GET /graph/code` 的 edges 出现 inherits/overrides。
