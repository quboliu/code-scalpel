# 04 部署与验证

> worktree 内不部署、不跑 docker compose。证据 = go build / go test / vitest 真实输出 + tsc 类型检查。
> live 对账由 host 部署后执行（见 05）。

## 改动文件清单

| 文件 | 改动 |
| --- | --- |
| `pkg/graph/neo4j/symbols.go` | reader 白名单 `type(r) IN [...]` 加 `'EXTENDS','OVERRIDES'`；更新 RelEdge / 函数注释 |
| `pkg/graph/neo4j/code_display_projection.go` | `edgeTotals` 枚举加 `"EXTENDS","OVERRIDES"`（诊断真相源）；更新 3 处注释 |
| `pkg/api/graph/code_graph_builder.go` | `cardsUaCodeEdgeType` 加 `overrides` 分支；`weightForCodeRelType` 加 EXTENDS=0.85/OVERRIDES=0.75；更新注释 |
| `web/app/.../cards/lib/cardsUaGraphTypes.ts` | `CARDS_UA_CODE_EDGE_TYPES` 加 `'overrides'` |
| `pkg/graph/neo4j/code_display_projection_test.go` | 新增 projection 层继承/重写边测试 |
| `pkg/api/graph/code_graph_test.go` | 新增 builder 层 EXTENDS→inherits / OVERRIDES→overrides 测试 |
| `web/app/.../ua-cards-code-native-adapter.test.ts` | 新增前端合同接受 inherits/overrides 测试 |

未碰 `code_graph_builder.go:309-344` 分组段（另一 agent 地盘）。

## 基线（改动前）

- `go build ./...` → 退出 0。
- `go test ./pkg/graph/neo4j/... ./pkg/api/graph/...` → 两包均 `ok`。

## 改动后验证（真实输出）

### Go 构建 + vet
```
go build ./...            → 退出 0
go vet ./pkg/graph/neo4j/... ./pkg/api/graph/...  → 退出 0
```

### Go 单测（target 包，-count=1 绕缓存）
```
ok  github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j  0.011s
ok  github.com/quboliu/code-scalpel/backend/pkg/api/graph    0.107s
```

新增两测显式跑（-v -count=1）：
```
=== RUN   TestAssembleCodeProjectionKeepsInheritanceAndOverrideEdges
--- PASS: TestAssembleCodeProjectionKeepsInheritanceAndOverrideEdges (0.00s)
=== RUN   TestBuildCardsUaCodeGraphMapsInheritanceAndOverrideEdges
--- PASS: TestBuildCardsUaCodeGraphMapsInheritanceAndOverrideEdges (0.00s)
```

断言覆盖：
- projection：EXTENDS/OVERRIDES 进 `RelationEdges`（各 1）+ `EdgeTotals`（各 {1,1}）；
  dangling EXTENDS（目标非 anchored）被排除；CALLS 不回归 {1,1}；RETURNS/IMPLEMENTS/EMBEDS 仍 {0,0}。
- builder：`out.Edges` 出现 `type:"inherits"`(class:Derived→class:Base) 与
  `type:"overrides"`(method:Derived.run→method:Base.run)；权重 ∈ [0,1]；
  `diagnostics.totals.edges["extends"]`/`["overrides"]` 各 {1,1}（按 IR 原型小写化 key，诊断诚实）。

### 前端 vitest
```
npm test -- ua-cards
Test Files  59 passed (59)
     Tests  281 passed (281)
```
新增测试单独跑（-t "inheritance"）：`Test Files 1 passed / Tests 1 passed`。
断言：含 inherits + overrides 边的 native 图被合同接受（非 invalid_graph、diagnostics 为空），
relations 透传 relType 为 `inherits` / `overrides`。

### 前端类型检查（tsc --noEmit）
- 我改动的两个前端文件（`cardsUaGraphTypes.ts`、`ua-cards-code-native-adapter.test.ts`）**零 tsc 错误**。
- tsc 报出的 4 个错误均在**未被本任务改动**的既有测试文件
  （`ua-cards-code-source-api` / `ua-cards-domain-mode` / `ua-cards-filter-summary` /
  `ua-cards-mobile-controls`），属仓库既存类型漂移，与本改动无关
  （`git status` 确认这些文件不在本次变更集内）。

## 不回归确认

- 既有 4 类边（CALLS/RETURNS/IMPLEMENTS/EMBEDS）映射与计数路径未改，单测断言 CALLS {1,1}、
  其余三类 {0,0}（无 fixture 时）。
- 既有 builder/projection 测试（含 `TestBuildCardsUaCodeGraphDerivesPackageFileSymbolRoles`、
  `TestAssembleCodeProjectionFullWhenUnderBudget` 等）全部继续 PASS。
- 前端 281 测试全绿，含既有 adapter / model / contracts 测试。

## 限制（诚实声明）

- reader 的 Cypher 白名单本身需 Neo4j 端到端才能验证；本层以 projection 纯函数测试为诚实证据，
  Cypher 串改动（加两个字符串字面量）极低风险，最终由 host live 对账兜底。
- 共享 reader 改动对 Map GeoJSON 的"继承/重写道路"增益，单测层未覆盖（Map 测试在 map_geojson_test.go，
  relType 透传逻辑未变），由 live 观察 Map 即可。
