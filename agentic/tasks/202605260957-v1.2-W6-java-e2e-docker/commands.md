# commands.md — W6 Java JDT e2e in docker

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605260957 |
| 2 | `git log --oneline -3 && git status -s` | 确认 main HEAD 30340eb + 干净 | OK |
| 3 | `rg -o "NodeType_NODE_TYPE_[A-Z_]+\|EdgeType_EDGE_TYPE_[A-Z_]+" pkg/analyzer/javajdt --glob '*.go' --glob '!**/*_test.go'` | 实测 W5 累计：11 NT + 15 ET | OK |
| 4 | Read ADR-0003 / kickoff §5 / 03-design.md | 现状分析 + 验收门槛对照 | OK |
| 5 | agy `-p ... --print-timeout 8m` | 调研 ADR ❌/⚠️ + jdt.ls reachable 候选 | 失败：agy print 模式无仓库 read 权限，8min 超时 0 输出；改自查 |
| 6 | Read ADR-0001 proto vocab | 确认 ET 词表 32 项无 OVERRIDES/ANNOTATED_BY，Java-applicable 真新 ET 只 6 项 | OK |
| 7 | 撰写 01-requirements.md / 02-current-state.md / 03-design.md / 04 / 05 模板 | 5 份 task docs | OK |
| 8 | `git add agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/ && git commit -m "docs(task): v1.2 W6 sub-task — Java JDT e2e in docker 设计"` | 落 docs commit | 待跑 |
| 9 | `git worktree add ../code-scalpel.w6-spark feat/w6-spark && git worktree add ../code-scalpel.w6-gpt55h feat/w6-gpt55h` | 双 worktree | 待跑 |
| 10 | spark codex 双路并行: `codex exec -m gpt-5.3-codex-spark --sandbox workspace-write` | W6 实施 track A（cmd/spike-jdt + scripts + expressions.go）| 待跑 |
| 11 | gpt55h codex 双路并行: `codex exec --sandbox workspace-write` (default gpt-5.5 high) | W6 实施 track B（module.go + lambdas.go + symbols.go + ADR）| 待跑 |
| 12 | diff 双 worktree | 选优 | 待跑 |
| 13 | cp 选优产物 → main worktree | 落 main | 待跑 |
| 14 | `go build/vet/test ./pkg/analyzer/javajdt/... ./cmd/spike-jdt/...` on main | 主分支验证 | 待跑 |
| 15 | `bash scripts/spike-java-e2e.sh` | docker 真跑 jdt.ls + snapshot 落盘 | 待跑 |
| 16 | `jq '[.nodes[].type] \| unique \| length'` + edges | 验 ≥12 NT + ≥21 ET | 待跑 |
| 17 | `git add + commit + git worktree remove` | 闭环 | 待跑 |
