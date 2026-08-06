# commands.md：P0.1 vocab integration 命令记录

> task-id：202605252335-v1.1-sprint-P0.1-vocab-integration

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 sub-task 文档 | 落盘 design | ✅ |
| 2 | `git add ... + git commit` | 主仓 task 设计 commit | ⏳ |
| 3 | `git worktree add ../feat/v1.1-sprint.P0.1-vocab.spark` | Track A worktree | ⏳ |
| 4 | `git worktree add ../feat/v1.1-sprint.P0.1-vocab.gpt55h` | Track B worktree | ⏳ |
| 5 | `codex exec -m gpt-5.3-codex-spark --sandbox workspace-write ...` 在 spark worktree | Track A 实施 | ⏳ |
| 6 | `codex exec --sandbox workspace-write ...`（默认 gpt-5.5 high）在 gpt55h worktree | Track B 实施 | ⏳ |
| 7 | Claude 跑 `migrate_v1.1_vocab.go --dry-run` 真 Neo4j | 扫描报告数据 | ⏳ |
| 8 | Claude 填 `docs/adr/0003-vocabulary-coverage-matrix.md` Go 列 | ADR 实测填充 | ⏳ |
| 9 | Claude diff A vs B + 选优 / 合并 | 选优决策 | ⏳ |
| 10 | `git merge --no-ff` 选定分支 → main | 合 main | ⏳ |
| 11 | 全局 gate（go build/test）| 验证 | ⏳ |
| 12 | 填 04 + 05 + commit 闭环 | task 闭环 | ⏳ |
