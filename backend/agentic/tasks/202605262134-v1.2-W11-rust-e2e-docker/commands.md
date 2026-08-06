# commands.md — W11 Rust e2e in docker

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605262134 |
| 2 | Write 5+1 docs | task 模板 | ✅ |
| 3 | `git worktree add ../code-scalpel.w11 -b feat/w11-rust-e2e` | 起 worktree | ✅ |
| 4 | `nohup codex exec --sandbox workspace-write "$(cat prompt.md)" &` | codex gpt-5.5 high 独跑（与 W9 codex 并行；72978 tokens / ~3 min）| ✅ |
| 5 | Monitor `tail -f log \| grep "tokens used"` | 后台监听 codex 完成 | ✅ |
| 6 | cp worktree files to main + `go build/vet/bash -n` 三连 | 验证 | ✅ PASS |
| 7 | `git commit` W11 harness | 闭环 harness | 进行中 |
| 8 | docker build + 真跑 + baseline 落盘 | follow-up sub-commit | 推迟（v1.2 final tag 前批量做）|
