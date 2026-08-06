# commands.md

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `go test ./pkg/queue -cover` 定基线 | 现状 | 21.6% |
| 2 | codex 写 sqlite + 集成测试 | 体力活 | 生产未动，sqliteLockCompatPool 剥 SKIP LOCKED |
| 3 | 组长 review 断言强度 + 确认生产未动 | 红线 | 断真实字段/时间窗，非走过场 |
| 4 | `go test ./pkg/queue -cover` | 覆盖率对账 | 21.6%→42.3% |
| 5 | 一次性 pgvector @15497 + `go test -tags=integration -race` | 并发防重派 | TestConcurrentDequeueDoesNotDispatchSameJobTwice PASS |
| 6 | commit/merge | 合入 | 见 05 |
