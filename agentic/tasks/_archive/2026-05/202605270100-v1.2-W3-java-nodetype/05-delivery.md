# 05-交付总结：W3 Java NodeType

> task-id：202605270100-v1.2-W3-java-nodetype
> 状态：⚠️ 代码与验证已闭环；Git commit 受沙箱阻塞

## 交付内容

本任务已把 `JdtAnalyzer.Analyze` 从 W2 stub 升级为基于 jdt.ls `textDocument/documentSymbol` 的 Java NodeType 真产出流程：启动 jdt.ls、初始化 LSP、等待 workspace ready、遍历 `.java` 文件、发送 `didOpen` 与 `documentSymbol`、递归解析 `DocumentSymbol` 树、补齐每包一次的 PACKAGE node 与每文件一次的 FILE node，并填充 `AnalysisMetrics`。

新增 `pkg/analyzer/javajdt/files.go` 实施 Java 文件遍历；新增 `pkg/analyzer/javajdt/symbols.go` 实施 LSP symbol 类型、递归解析、Entity ID 命名和 kind → `NodeType` 映射；新增 `pkg/analyzer/javajdt/symbols_test.go` 覆盖 kind 映射、嵌套参数、jdt.ls sample 与 unknown kind skip；扩展 `pkg/analyzer/javajdt/analyzer_test.go` 覆盖 mock LSP e2e、ctx cancellation 与目录跳过。

## 约束确认

- 未修改 Analyzer interface / Registry / Router / config。
- 未触碰 `rustanalyzer/`。
- 未实施 EdgeType。
- 单测不依赖真实 jdt.ls。
- LSP request / initialize / shutdown 使用 30 秒 timeout，避免卡死。

## 验证结论

`go build`、`go test -v -count=1`、`go vet` 对 `./pkg/analyzer/javajdt/...` 均已通过。代码与验证闭环；`git add && git commit` 因当前沙箱无法写入 worktree 对应的 git metadata（`.git/worktrees/.../index.lock` 报 `Read-only file system`）而未能完成，需要在具备该路径写权限的环境中执行提交。
