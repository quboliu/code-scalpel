# commands.md：P0.2 fingerprint baseline 命令记录

> task-id：202605252340-v1.1-sprint-P0.2-fingerprint-baseline

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 sub-task 文档 | 落盘 design | ✅ |
| 2 | `git add ... + git commit` | 主仓 task 设计 commit | ⏳ |
| 3 | `git worktree add ../feat/v1.1-sprint.P0.2-fingerprint.spark` | Track A worktree | ⏳ |
| 4 | `git worktree add ../feat/v1.1-sprint.P0.2-fingerprint.gpt55h` | Track B worktree | ⏳ |
| 5 | `codex exec -m gpt-5.3-codex-spark --sandbox workspace-write ...` 在 spark worktree | Track A 实施 | ⏳ |
| 6 | `codex exec --sandbox workspace-write ...`（默认）在 gpt55h worktree | Track B 实施 | ⏳ |
| 7 | Claude DSN keepalive + schema lint | 同步任务 | ⏳ |
| 8 | Claude diff A vs B + 选优 / 合并 | 选优决策 | ⏳ |
| 9 | `git merge --no-ff` 选定分支 → main | 合 main | ⏳ |
| 10 | 全局 gate（go build/test）| 验证 | ⏳ |
| 11 | 填 04 + 05 + commit 闭环 | task 闭环 | ⏳ |
