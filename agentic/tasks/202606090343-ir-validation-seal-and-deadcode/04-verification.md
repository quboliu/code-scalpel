# 04 部署与验证

## 构建

- `go build ./...` → 通过（无输出）。

## 单测

- `go test ./pkg/graph/neo4j/... ./pkg/ir/... ./pkg/metrics/...`
  - `pkg/graph/neo4j` → ok（含新增 `validate_ir_test.go`）
  - `pkg/ir` → no test files（薄封装，无新增逻辑）
  - `pkg/metrics` → ok
- `go test ./pkg/worker/...` → ok（写入接口消费方回归）。
- `go vet ./pkg/graph/neo4j/... ./pkg/metrics/...` → 通过。

新增单测覆盖：

- `TestValidateIR_AcceptsAllMappableNodeTypes`：白名单全集通过。
- `TestValidateIR_RejectsInvalidNodeType`：UNSPECIFIED / 999 / -1 被拒且带 node_id 上下文。
- `TestValidateIR_EquivalentToScatteredNodeGate`：逐类型对照收口前散落逻辑
  （ValidateNodeType + nodeTypeToLabel）的接受/拒绝判定，断言 validateIR 逐点等价。
- `TestValidateIR_DuplicateNodeIDsAreWarnOnly`：2 个重复 id → metric +2、**不返回 error**。
- `TestValidateIR_NoDuplicatesNoMetric`：无重复时 metric 不动。

## CLI 冒烟（证明 pkg/ir 仍活、未被破坏）

- `go run ./cmd/cli -lang=go -dir=. -pattern=./pkg/ir/... -format=ir` → 正常产出 IR 摘要
  （Total Nodes 26572 / Total Edges 364312），exit 0。证明 legacy CLI 的 IR 路径
  （经 `pkg/ir`）功能正常。

## go.mod 变化

- 使用 `prometheus/client_golang/prometheus/testutil`（测试断言 metric 值）引入一条
  test-only 间接依赖 `github.com/kylelemons/godebug v1.1.0 // indirect`，经
  `go mod tidy` 落入 go.mod/go.sum。已在 cache，无网络拉取。

## Host live 验证（2026-06-09，host 在 deployments 栈执行）

worker 重建（含 validateIR/checkDuplicateNodeIDs），对 6 个语言样例项目 force=true
重新 ingest（analyze 端点 language 枚举为 go/java/python/c/cpp/rust，**不含 typescript**）：

| 语言 | 样例 | job 结果 |
| --- | --- | --- |
| go | prometheus | success（大仓，~600s）|
| java | spring-core | success |
| python | fastapi | success |
| c | redis | success |
| cpp | leveldb | success |
| rust | tokio | success |

- 全程 `codescalpel_graph_duplicate_node_ids_total = 0`（基线 0 → 终值 0）。
- worker 日志无 `duplicate node id` 告警、无 `ir validation failed`。

**结论**：
1. validateIR 收口**正确且非破坏**——6 引擎合法 IR 无一被拒（全 success）。
2. 这 6 个引擎在单个 AnalysisResult 内**不产生重复 node id**。

## fail-closed 升级决策：暂不升级，保持 warn-only

- **证据缺口**：TS 路径确实存在（zod 有 400 节点图谱 + 05-28 成功的 typescript ingest
  job），但 analyze 端点不收 `typescript`，本轮无法重 ingest 验证 TS 的 dup 情况。
- **决策**：把 `checkDuplicateNodeIDs` 升级为 `validateIR` 内 fail-closed 留作 follow-up，
  **gated on TS 路径 dup 验证**。理由：贸然把 dup 设 fatal 可能在未验证的 TS ingest
  路径上引入回归，违反"不在未验证路径上破坏功能"。warn-only + metric 已能观测，
  升级是 1 行改动，安全可延。
