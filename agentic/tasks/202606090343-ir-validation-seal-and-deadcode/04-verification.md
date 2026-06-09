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

## 未做的 live 验证（交 host）

- worktree 禁止跑 docker compose / live 栈，故 C 项 node-ID 去重的"真实样例 ingest
  是否触发"未在 live 验证。warn-only 故意不 fail-closed，待 host 验证后再决定升级。
  具体待验项见 05 §交付。
