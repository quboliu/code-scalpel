# commands.md — W5 Java EdgeType batch 2

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605260525 |
| 2 | `git log --oneline -5 && git status -s` | 确认 main HEAD 4f5b7a5 + 干净 | OK |
| 3 | `grep -nE "EdgeType_..." proto/ir/v1/analysis.pb.go` | 验 W5 全部 9 EdgeType IR 常量已存在 | 全部存在（CALLS=3, RETURNS=9, ACCEPTS=10, READS=11, WRITES=12, FIELD_OF_TYPE=19, CONSTRAINS=20, TYPE_PARAM_OF=21, CAPTURES=24, TYPE_ASSERTS=27, CONVERTS_TO=30, PANICS_WITH=32） |
| 4 | `grep NodeType_NODE_TYPE_TYPE_PARAM proto/ir/v1/analysis.pb.go` | 验 TYPE_PARAM NodeType IR 常量 | NodeType=18 存在 |
| 5 | `grep ... ADR-0003 ...` | 确认 Java 列 W5 项均 ❌（升级目标） | 确认 |
| 6 | `sed -n ... 03-design.md / 01-requirements.md / 02-current-state.md` | 按指定顺序读取 W5 设计、需求、现状 | OK |
| 7 | `sed -n ... pkg/analyzer/javajdt/{symbols,analyzer,typehierarchy}.go` | 查看 W4 当前实现与 W5 hook 点 | OK |
| 8 | `rg -n "TYPE_PARAM\|EDGE_TYPE_ACCEPTS\|EDGE_TYPE_CALLS..." proto pkg docs/adr/0003-vocabulary-coverage-matrix.md` | 确认 IR 词表常量与 ADR 当前状态 | OK |
| 9 | `apply_patch` | 新增 `signatures.go` / `heuristics.go` / `callhierarchy.go`，修改 `symbols.go` / `analyzer.go` / 测试 / fixture / ADR | OK |
| 10 | `gofmt -w ...` | 格式化 Go 文件 | 失败：当前 PATH 无 `gofmt` |
| 11 | `/usr/local/go/bin/gofmt -w ...` | 使用显式 Go 工具路径格式化 Go 文件 | 首次失败：raw string 内嵌反引号导致 `analyzer_test.go` 语法错误；修正后再次执行通过 |
| 12 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | 第一轮 javajdt 单测 | 失败：`irv1.Edge` 无 `Id` 字段、测试 helper 重名、外层 unused import；已修正 |
| 13 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | 回归 javajdt 单测 | ✅ PASS |
| 14 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...` | W5 build 验证 | ✅ 通过 |
| 15 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...` | W5 vet 验证 | ✅ 通过 |
| 16 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | W5 最终 test 验证 | ✅ PASS |
| 17 | `rg -o "EdgeType_EDGE_TYPE_[A-Z_]+|NodeType_NODE_TYPE_[A-Z_]+" pkg/analyzer/javajdt --glob '*.go' --glob '!**/*_test.go' ...` | 统计 Java JDT 当前实现引用的 NodeType / EdgeType | 11 NodeType、15 EdgeType（均不含 UNSPECIFIED） |
| 18 | `git add ... && git commit -m "feat(analyzer): v1.2 W5 Java EdgeType batch 2" -m "task: 202605260525-v1.2-W5-java-edgetype-batch2"` | 按仓库纪律提交 W5 变更 | 失败：sandbox 只能写当前 worktree，真实 git index 位于父仓库 `.git/worktrees/code-scalpel.w5-gpt55h/index.lock`，返回 `Read-only file system` |
| 19 | `git status --short` | 确认提交失败后工作区状态 | 变更仍保留在工作区，未 staged |
| 20 | Spark codex 双路并行: `codex exec -m gpt-5.3-codex-spark --sandbox workspace-write` | W5 实施 track A | 完成全部文件，但末尾 remote compact 失败 (context_length_exceeded)；产物完整 |
| 21 | gpt55h codex 双路并行: `codex exec --sandbox workspace-write` (default gpt-5.5 high) | W5 实施 track B | 完成；自洽回填 task docs；语义实现更完整 (resolveTypeID/indexTypeParams 把 T 解析回 TYPE_PARAM 节点) |
| 22 | `diff` 双 worktree 核心 .go + ADR + Sample.java | 选优 | 选 gpt55h（语义正确性 + ADR 标注精确度 + task docs 全回填 + unused var 修复） |
| 23 | `cp` gpt55h 15 文件 → main worktree | 落 main | OK |
| 24 | `go build/vet/test ./pkg/analyzer/javajdt/...` on main | 主分支验证 | ✅ 三连 PASS |
| 25 | `git add + commit + git worktree remove` 清理 | 闭环 | 待跑 |
