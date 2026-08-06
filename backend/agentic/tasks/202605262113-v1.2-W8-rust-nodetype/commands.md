# commands.md — W8 Rust NodeType

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605262113 |
| 2 | `git log --oneline -5 && git status -s` | 确认 main HEAD 3b5c2bc + 干净 | OK |
| 3 | Explore subagent | 摸 Java JDT W3 NodeType 落点 + W7 Rust framework gap + rust-analyzer kind 映射 + fixture 镜像基线 | ✅ 报告齐 |
| 4 | `rg NodeType_NODE_TYPE_ pkg/analyzer/rustanalyzer ...` | 实测 W7 累计 emit：0 NT | ✅ confirmed |
| 5 | Write 01/02/03/04/05/commands docs | 5+1 份 task docs | ✅ |
| 6 | `git worktree add ../code-scalpel.w8 -b feat/w8-rust-nodetype` | 起 worktree | ✅ |
| 7 | `nohup codex exec --sandbox workspace-write "$(cat prompt.md)" &` | codex gpt-5.5 high 独跑（6:36 elapsed / 84346 tokens / 三连 PASS / 11 NodeType emit）| ✅ |
| 8 | Monitor `tail -f log \| grep -E "tokens used\|FAIL\|^ok"` | 后台监听 codex 完成/错误信号 | ✅ 触发 "ok / tokens used" |
| 9 | `cp` worktree 文件到 main + `git status` | 合并 | ✅ |
| 10 | `go build/vet/test ./pkg/analyzer/rustanalyzer/...` 在 main | 验证 | ✅ 三连 PASS |
| 11 | `rg NodeType_NODE_TYPE_ \| sort -u` | 实测 11 unique NodeType (excl. UNSPECIFIED) | ✅ ≥10 |
| 12 | Edit ADR-0003 11 行 Rust 列 + v0.6.0 history | 同步词表 | ✅ |
| 13 | `git add` 指定文件 + `git commit` | 闭环 | 进行中 |
| 14 | `git worktree remove ../code-scalpel.w8` | 清理 | 进行中 |
