# commands.md：W2 P0.2 executor integration

> task-id：202605260805-v1.1-sprint-W2-P0.2-executor-integration

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 sub-task 文档 | 落盘 design | ✅ |
| 2 | `git add ... + commit` | task 设计 commit | ⏳ |
| 3 | `git worktree add ../feat/v1.1-sprint.W2.P0.2-executor.spark` | Track A | ⏳ |
| 4 | `git worktree add ../feat/v1.1-sprint.W2.P0.2-executor.gpt55h` | Track B | ⏳ |
| 5 | `codex exec -m gpt-5.3-codex-spark ...` | A 实施 | ⏳ |
| 6 | `codex exec ...`（默认 gpt-5.5 high）| B 实施 | ⏳ |
| 7 | Claude diff + 选优 + 合 main | 选优 | ⏳ |
| 8 | 全局 gate | 验证 | ⏳ |
| 9 | 04 + 05 闭环 | task 闭环 | ⏳ |
