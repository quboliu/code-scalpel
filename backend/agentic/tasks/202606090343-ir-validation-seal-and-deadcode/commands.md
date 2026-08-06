# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -rn "code-scalpel/pkg/ir" --include=*.go .` | 复核 pkg/ir importer | 唯一命中 cmd/cli/legacy_analysis.go:12 |
| 2 | `grep -rn legacy ... cmd/cli/` + Read main.go/legacy_analysis.go | 复核 legacy CLI 是否用户可用 | 确认默认/兜底路径，用户可用 |
| 3 | `grep -rn "ValidateBatchOutDegree" pkg/` | 复核是否被实际调用 | 命中生产 writer.go:749，前提证伪 |
| 4 | `grep -oE "NODE_TYPE_[A-Z_]+" proto/ir/v1/*.go` | 核对枚举覆盖 | 18 个可映射类型，与 nodeTypeToLabel 一致 |
| 5 | Read writer.go / vocab_validator.go / vocab_constraint.go / metrics/graph.go | 现状分析 | 见 02 |
| 6 | Edit metrics/graph.go | 新增 duplicate_node_ids_total metric | 成功 |
| 7 | Write pkg/graph/neo4j/validate_ir.go | validateIR + checkDuplicateNodeIDs | 成功 |
| 8 | Edit writer.go ×4 | 接入 validateIR + 移除重复 node 校验 | 成功 |
| 9 | Write pkg/graph/neo4j/validate_ir_test.go | A 等价 + C warn-only 单测 | 成功 |
| 10 | `go build ./...` | 全量构建 | 通过 |
| 11 | `go mod tidy` | testutil 引入 godebug 间接依赖 | go.mod/go.sum +1 行（test-only） |
| 12 | `go test ./pkg/graph/neo4j/... ./pkg/ir/... ./pkg/metrics/...` | 目标包单测 | ok / no test files / ok |
| 13 | `go vet ./pkg/graph/neo4j/... ./pkg/metrics/...` + `go test ./pkg/worker/...` | vet + 消费方回归 | 通过 / ok |
| 14 | `go run ./cmd/cli -lang=go -dir=. -pattern=./pkg/ir/... -format=ir` | 证明 pkg/ir 仍活 | exit 0，产出 IR 摘要 |
