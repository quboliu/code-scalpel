# commands.md：W2 P0.4 benchmark baseline

> task-id：202605260815-v1.1-sprint-W2-P0.4-benchmark-baseline

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 sub-task 文档 | 落盘 design | ✅ |
| 2 | `git add ... + commit` | task 设计 commit | ⏳ |
| 3 | `git worktree add ../feat/v1.1-sprint.W2.P0.4-benchmark.spark` | Track A | ⏳ |
| 4 | `git worktree add ../feat/v1.1-sprint.W2.P0.4-benchmark.gpt55h` | Track B | ⏳ |
| 5 | `codex exec -m gpt-5.3-codex-spark ...` | A 实施 18 metric + binaries | ⏳ |
| 6 | `codex exec ...`（默认 gpt-5.5 high）| B 实施 | ⏳ |
| 7 | Claude 跑 3 轮 baseline（依赖部署）| 数据采集 | ⏳ |
| 8 | Claude 反算阈值入 slo.yaml | PR-gate 准备 | ⏳ |
| 9 | Claude diff + 选优 + 合 main | 选优 | ⏳ |
| 10 | 全局 gate + 04+05 闭环 | task 闭环 | ⏳ |
