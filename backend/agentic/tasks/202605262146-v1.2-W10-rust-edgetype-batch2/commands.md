# commands.md — W10 Rust EdgeType batch 2

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605262146 |
| 2 | `git log --oneline -3` | 确认 main HEAD 56352e0 | OK |
| 3 | `rg EdgeType_EDGE_TYPE_ pkg/analyzer/rustanalyzer` | 实测 W9 累计：7 ET | OK |
| 4 | Read Java W5 callhierarchy.go + signatures.go | 镜像基线 | OK |
| 5 | Write 5+1 docs | A 级 task docs | ✅ |
| 6 | `git worktree add ../code-scalpel.w10 -b feat/w10-rust-edges-batch2` | 起 worktree | ✅ |
| 7 | `nohup codex exec --sandbox workspace-write "$(cat prompt.md)" &` | codex gpt-5.5 high 独跑（~12 min，含 verbose diff dump 收尾；4 次 ok 测试 PASS）| ✅ |
| 8 | Monitor `tail -f log \| grep "tokens used\|^ok\|FAIL"` | 后台监听 | ✅ |
| 9 | cp 文件 + 三连 PASS | 验证 | ✅ |
| 10 | `rg EdgeType_EDGE_TYPE_ ...` | 实测 14 unique 非 UNSPECIFIED | ✅ ≥12 |
| 11 | Edit ADR-0003 7 行 Rust EdgeType 列 + v0.6.2 history | 同步词表 | ✅ |
| 12 | `git commit` + 清 worktree | 闭环 | 进行中 |
