# commands.md — W9 Rust EdgeType batch 1

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605262130 |
| 2 | `git log --oneline -3` | 确认 main HEAD b8abe5c | OK |
| 3 | `rg EdgeType_EDGE_TYPE_ pkg/analyzer/rustanalyzer` | 实测 W8 累计 emit：0 ET | confirmed |
| 4 | Write 01/02/03/04/05/commands docs | 5+1 份 task docs | ✅ |
| 5 | `git worktree add ../code-scalpel.w9 -b feat/w9-rust-edges-batch1` | 起 worktree | ✅ |
| 6 | `nohup codex exec --sandbox workspace-write "$(cat prompt.md)" &` | codex gpt-5.5 high 独跑（与 W11 codex 并行；~8.5 min；中途撞 FAIL 自修测试期望）| ✅ |
| 7 | Monitor `tail -f log \| grep "tokens used\|FAIL\|^ok"` | 后台监听 codex 完成/错误 | ✅ 触发多次 |
| 8 | cp 文件到 main + 三连 PASS | 验证 | ✅ |
| 9 | `rg EdgeType_EDGE_TYPE_ \| sort -u` | 实测 7 unique 非 UNSPECIFIED | ✅ ≥5 |
| 10 | Edit ADR-0003 7 行 Rust EdgeType 列 + v0.6.1 history | 同步词表 | ✅ |
| 11 | `git commit` + 清 worktree | 闭环 | 进行中 |
