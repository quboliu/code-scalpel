# commands.md — S1 后端地基实施记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep / Read 现状代码（pkg/graph/layout, neo4j/layout.go, config, worker） | S1 改造点勘察 | 完成，产出 02-current-state.md |
| 2 | `go build ./pkg/graph/layout/` | 编译 layout 包（增量验证） | 多轮：先报 undefined fileGroup/localComm/EdgeCount，修复后通过 |
| 3 | `go vet ./pkg/graph/layout/` | 静态检查 | 通过 |
| 4 | `go test ./pkg/graph/layout/` | layout 单测（确定性 + 新增契约/路由/版本） | 通过（先修旧 threshold 测试为 D9 新语义、squarify 不重叠 bug、社区 shelf-pack 替换 treemap） |
| 5 | `go test -race ./pkg/graph/layout/` | 竞态检测 | 通过 |
| 6 | `go test -bench=BenchmarkComputeSynthetic1e4/1e5 -benchtime=1x` | 成本基线（三高意识） | 10k/30k=48ms；100k/300k=288ms，远低于 redis 5min 预算 |
| 7 | `go build ./...` | 全仓编译（含 neo4j 持久化 + config + 两处 wiring） | 通过 |
| 8 | `go test ./pkg/worker/ ./pkg/api/graph/ ./pkg/graph/...` | 回归 | 全绿 |
| 9 | `go test ./tests/graphtest/ -run TestLayoutContract` | graphtest 契约（D10 道路零穿楼/节点零重叠 fail-closed） | 通过 |
| 10 | `gofmt -w` + `golangci-lint run`（layout/neo4j/graphtest） | 格式 + lint（gocritic performance 在 CI 启用） | 修掉 rangeValCopy×7 + ineffassign×1；仅剩 main 既有死代码 toInt64（非本次引入） |
