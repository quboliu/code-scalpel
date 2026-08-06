# 04-验证：W2 P0.4 benchmark baseline

> task-id：202605260815-v1.1-sprint-W2-P0.4-benchmark-baseline
> 状态：✅ 代码侧验证已完成；真实 baseline 采集依赖部署环境，未在本次 worktree 执行

| 项 | 状态 | 结果 |
|---|---|---|
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./...` | ✅ | 全仓编译通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/metrics/...` | ✅ | metrics 单测通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./...` | ✅ | vet 通过 |
| 18 项 metric 注册 + label 命名规范 | ✅ | 通过 `pkg/metrics/*_test.go` 校验 descriptor 名称、label 与 gather 注册 |
| k6 脚本解析 | ✅ | `k6 inspect scripts/perf/api/project-crud.k6.js` 通过 |
| Worker bench binary compile + `--help` | ✅ | `go build ./cmd/bench-worker/` 通过；`./bench-worker --help` 可输出 usage |
| Neo4j bench binary compile + `--help` | ✅ | `go build ./cmd/bench-neo4j/` 通过；`./bench-neo4j --help` 可输出 usage |
| Worker bench 跑出真实基线 JSON | ⏳ | 本次按 prompt 不真跑，需部署/fixture 环境 |
| Neo4j read bench 跑出真实基线 JSON | ⏳ | 本次按 prompt 不真跑，需已有 seed project + Neo4j |
| `benchmark_runs` schema 落地 | ✅ | 新增 `internal/database/migrations/v1.1_benchmark_runs.sql` |
| `benchmark_runs` sample row 入库 | ⏳ | 依赖 Postgres 部署环境，未执行 |
| 3 轮 baseline 跑 + 入库 | ⏳ | 依赖部署环境，未执行 |
| `slo.yaml` 反算阈值填入 | ⏳ | 初版 stub 已落地；实测 baseline 后回填 |
| Codex A vs B 选优 | ⏳ | 需上层 reviewer 对比双 worktree |
| 合 main + 全局 gate | ⏳ | 需选优后执行 |
