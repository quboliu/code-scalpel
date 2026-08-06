# commands.md — W6 Java JDT e2e in docker

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605260957 |
| 2 | `git log --oneline -3 && git status -s` | 确认 main HEAD 30340eb + 干净 | OK |
| 3 | `rg -o "NodeType_NODE_TYPE_[A-Z_]+\|EdgeType_EDGE_TYPE_[A-Z_]+" pkg/analyzer/javajdt --glob '*.go' --glob '!**/*_test.go'` | 实测 W5 累计：11 NT + 15 ET | OK |
| 4 | Read ADR-0003 / kickoff §5 / 03-design.md | 现状分析 + 验收门槛对照 | OK |
| 5 | agy `-p ... --print-timeout 8m` | 调研 ADR ❌/⚠️ + jdt.ls reachable 候选 | 失败：agy print 模式无仓库 read 权限，8min 超时 0 输出；改自查 |
| 6 | Read ADR-0001 proto vocab | 确认 ET 词表 32 项无 OVERRIDES/ANNOTATED_BY，Java-applicable 真新 ET 只 6 项 | OK |
| 7 | 撰写 01/02/03/04/05/commands 模板 | 5+1 份 task docs | OK |
| 8 | `git commit -m "docs(task): v1.2 W6 sub-task ..."` | 落 docs commit | ✅ commit e3505b8 |
| 9 | `git worktree add ../code-scalpel.w6-spark feat/w6-spark && add ../code-scalpel.w6-gpt55h feat/w6-gpt55h` | 双 worktree | OK |
| 10 | spark codex 双路并行：`codex exec -m gpt-5.3-codex-spark --sandbox workspace-write` | spark 范围：cmd/spike-jdt + scripts/spike-java-e2e.sh + expressions.go + 单测 | ✅ 完成；build/vet/test PASS；docker 权限不足 e2e 没跑 |
| 11 | gpt55h codex 双路并行：`codex exec --sandbox workspace-write`（default gpt-5.5 high）| gpt55h 范围：module.go + lambdas.go + symbols.go + analyzer.go + fixtures + ADR | ✅ 完成；build/vet/test PASS；12 NT + 16 ET（不含 spark 的 5 个新 ET） |
| 12 | diff 双 worktree | 决定 merge 策略：互补不竞争 | OK |
| 13 | cp 各自专属文件 + 合并 analyzer.go (gpt55h base) + analyzer_test.go (spark base) | 落 main worktree | ✅ |
| 14 | Edit analyzer.go 加 parseExpressionEdges 行 + analyzer_test.go 加 heuristic_java_lambda_capture allowlist | 完成合并 | ✅ |
| 15 | `go build/vet/test ./pkg/analyzer/javajdt/... ./cmd/spike-jdt/...` on main | 主分支验证 | ✅ 三连 PASS |
| 16 | `rg -o "NodeType_NODE_TYPE_[A-Z_]+\|EdgeType_EDGE_TYPE_[A-Z_]+" pkg/analyzer/javajdt --glob '*.go' --glob '!**/*_test.go'` | 主分支 grep 实测 | ✅ 12 NT + 21 ET |
| 17 | `bash scripts/spike-java-e2e.sh`（无 .project）| docker 真跑 jdt.ls + snapshot 落盘 | ⚠️ 跑通；snapshot 17 nodes/7 edges；NodeType 6 + EdgeType 2 < 验收 ≥12+21 |
| 18 | Write `.project` + `.classpath` | 让 jdt.ls 把 fixture 当真 Java 项目 | OK |
| 19 | `bash scripts/spike-java-e2e.sh`（含 .project/.classpath）| 复跑 | ⚠️ 仍 17/7；analyze 16.5s（vs 9.7s）说明 jdt.ls 做了更多 indexing 但 documentSymbol 输出未变；jdt.ls 修改 .project 加 filteredResources 表明它确实 import 了 project |
| 20 | codex 评审 A/B/C 三方案 | 决策路径 | ❌ codex `--output-last-message` 模式 hung 29min 0 output；killed；user 让 Claude 自己定 |
| 21 | docker exec probe `/tmp/spike-jdt` raw stderr capture | 试 isolate jdt.ls 真实响应 | ⚠️ shutdown timeout；spike 进程在 docker 容器内 build OK 但 stderr 抓取链 broken |
| 22 | 决策：commit W6 当前状态（代码 12+21 + harness + .project/.classpath + snapshot 真跑 gap）+ 落 W6.1 follow-up | W6 半闭环 ship | 进行中 |
| 23 | `git add + git commit` 落 W6 + worktree 清理 | 闭环 | 进行中 |
| 24 | 并行：派 codex (default) 在 worktree 起 W7 Rust analyzer framework | 利用 codex 并行 unblock sprint | 进行中 |
