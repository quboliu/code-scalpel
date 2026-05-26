# 04-验证：W2 P0.4 benchmark baseline

> task-id：202605260815-v1.1-sprint-W2-P0.4-benchmark-baseline
> 状态：⏳ 待实施完填

| 项 | 状态 |
|---|---|
| `go build ./...` | ⏳ |
| `go test ./pkg/metrics/...` | ⏳ |
| 18 项 metric 注册 + label 命名规范 | ⏳ |
| k6 脚本 `k6 run --no-thresholds project-crud.k6.js` 通 create 200/201 | ⏳ |
| Worker bench binary 跑出基线（json 输出）| ⏳ |
| Neo4j read bench binary 跑出基线 | ⏳ |
| `benchmark_runs` schema 落 + sample row | ⏳ |
| 3 轮 baseline 跑 + 入库 | ⏳ |
| `slo.yaml` 反算阈值填入 | ⏳ |
| Codex A vs B 选优 | ⏳ |
| 合 main + 全局 gate | ⏳ |
