# commands.md：W3 Java NodeType

> task-id：202605270100-v1.2-W3-java-nodetype

| # | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' agentic/tasks/202605270100-v1.2-W3-java-nodetype/03-design.md` | 阅读完整代码规格 | ✅ |
| 2 | `sed -n '1,220p' agentic/tasks/202605270100-v1.2-W3-java-nodetype/01-requirements.md` | 阅读需求分析 | ✅ |
| 3 | `sed -n '1,240p' agentic/tasks/202605270100-v1.2-W3-java-nodetype/02-current-state.md` | 阅读现状分析 | ✅ |
| 4 | `git status --short --branch` | 检查工作区状态 | ✅ 当前分支 `feat/v1.2-W3.gpt55h` |
| 5 | `sed -n '1,260p' pkg/analyzer/javajdt/analyzer.go` | 查看 W2 stub 实现 | ✅ |
| 6 | `sed -n '1,320p' pkg/analyzer/lsp/client.go` | 查看 LSP client API | ✅ |
| 7 | `sed -n '1,220p' proto/ir/v1/analysis.proto` | 查看 IR proto 类型 | ✅ |
| 8 | `sed -n '1,260p' pkg/analyzer/javajdt/analyzer_test.go` | 查看 javajdt 既有测试 | ✅ |
| 9 | `sed -n '1,260p' pkg/analyzer/lsp/mock_test.go` | 查看 LSP mock 写法 | ✅ |
| 10 | `sed -n '1,260p' pkg/analyzer/lsp/protocol.go` | 查看 JSON-RPC/LSP envelope | ✅ |
| 11 | `sed -n '1,260p' pkg/analyzer/javajdt/jdt_process.go` | 查看 jdt.ls 启动实现 | ✅ |
| 12 | `rg "NodesByType|TotalNodes|NODE_TYPE_" pkg -g'*.go'` | 查看 Metrics 与 NodeType 既有用法 | ✅ |
| 13 | `rg "type AnalysisMetrics|type Node struct|type NodeType" proto/ir/v1 -g'*.go'` | 定位生成后的 proto Go 类型 | ✅ |
| 14 | `sed -n '1,220p' example/testdata/java-spike/Sample.java` | 查看 Java sample fixture | ✅ |
| 15 | `sed -n '1,220p' agentic/tasks/202605270100-v1.2-W3-java-nodetype/04-verification.md` | 查看验证文档现状 | ✅ |
| 16 | `sed -n '1,160p' agentic/tasks/202605270100-v1.2-W3-java-nodetype/05-delivery.md` | 查看交付文档现状 | ✅ |
| 17 | `sed -n '1,220p' agentic/tasks/202605270100-v1.2-W3-java-nodetype/commands.md` | 查看命令记录现状 | ✅ |
| 18 | `sed -n '1,140p' pkg/analyzer/treesitter/common.go` | 尝试查看通用 node helper | ❌ 文件不存在，改用 `rg` 定位 |
| 19 | `rg "func CreateNode" -n pkg/analyzer` | 定位 treesitter node helper | ✅ |
| 20 | `rg --files pkg/analyzer/javajdt pkg/analyzer/treesitter` | 列出相关文件 | ✅ |
| 21 | `sed -n '1,180p' proto/ir/v1/analysis.pb.go` | 查看生成后的 NodeType enum | ✅ |
| 22 | `sed -n '1,220p' pkg/analyzer/golang/ir_converter.go` | 参考 Metrics 计数惯例 | ✅ |
| 23 | `apply_patch` | 实施 `analyzer.go`、新增 `files.go`、新增 `symbols.go` | ✅ |
| 24 | `apply_patch` | 补 rootDir 绝对路径归一化 | ✅ |
| 25 | `apply_patch` | 新增 `symbols_test.go` | ✅ |
| 26 | `apply_patch` | 扩展 `analyzer_test.go` mock e2e/cancel/walk 测试 | ✅ |
| 27 | `gofmt -w pkg/analyzer/javajdt/analyzer.go pkg/analyzer/javajdt/files.go pkg/analyzer/javajdt/symbols.go pkg/analyzer/javajdt/analyzer_test.go pkg/analyzer/javajdt/symbols_test.go` | 格式化 Go 文件 | ❌ PATH 中无 `gofmt` |
| 28 | `/usr/local/go/bin/gofmt -w pkg/analyzer/javajdt/analyzer.go pkg/analyzer/javajdt/files.go pkg/analyzer/javajdt/symbols.go pkg/analyzer/javajdt/analyzer_test.go pkg/analyzer/javajdt/symbols_test.go` | 格式化 Go 文件 | ✅ |
| 29 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | 运行目标包单测 | ✅ |
| 30 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...` | 运行目标包构建 | ✅ |
| 31 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...` | 运行目标包静态检查 | ✅ |
| 32 | `git diff -- pkg/analyzer/javajdt/analyzer.go pkg/analyzer/javajdt/files.go pkg/analyzer/javajdt/symbols.go pkg/analyzer/javajdt/analyzer_test.go pkg/analyzer/javajdt/symbols_test.go` | 检查代码 diff | ✅ |
| 33 | `git status --short` | 检查待提交文件 | ✅ |
| 34 | `apply_patch` | 更新 `04-verification.md`、`05-delivery.md`、`commands.md` | ✅ |
| 35 | `git diff --check` | 检查 diff 空白问题 | ✅ |
| 36 | `git status --short` | 提交前检查工作区状态 | ✅ |
| 37 | `git add ... && git commit -m ...` | 暂存并按 task-id 提交 W3 Java NodeType 实施 | ❌ 失败：无法创建 `.git/worktrees/v1.2-W3.gpt55h/index.lock`，当前沙箱对该 git metadata 路径是只读文件系统 |
| 38 | `git status --short` | 提交失败后确认工作区状态 | ✅ 变更保留在工作区，未暂存 |
| 39 | `git diff --check` | 提交失败后复查 diff 空白问题 | ✅ |
| 40 | `git diff --stat` | 汇总已跟踪文件 diff 规模 | ✅ |
