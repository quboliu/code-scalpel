# commands.md：W4 Java EdgeType batch 1

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 文档 | 设计 | ✅ |
| 2 | commit task 设计 | | ⏳ |
| 3 | 双 worktree + 派 codex | LSP edge 实施 | ⏳ |
| 4 | Claude 选优 + 合 main | | ⏳ |
| 5 | 04+05 闭环 | | ⏳ |
| 6 | `rg "parseDocumentSymbols\|countEdgesByType\|EdgesByType\|provenance" pkg/analyzer/javajdt pkg/analyzer/golang -g'*.go'` | 搜索 Java JDT 现有入口与 Go analyzer edge/provenance 参考 | ✅ 找到 `symbols.go` / `analyzer.go` 调用点与 Go 侧 metrics/provenance 模式 |
| 7 | `rg "EdgeType\|EDGE_TYPE" proto pkg/analyzer -g'*.go'` | 确认 EdgeType protobuf 枚举与既有使用方式 | ✅ 确认 6 个 W4 EdgeType 已存在 |
| 8 | `gofmt -w pkg/analyzer/javajdt/...` | 格式化修改文件 | ❌ PATH 无 `gofmt`，改用 `/usr/local/go/bin/gofmt` |
| 9 | `/usr/local/go/bin/gofmt -w pkg/analyzer/javajdt/symbols.go pkg/analyzer/javajdt/imports.go pkg/analyzer/javajdt/typehierarchy.go pkg/analyzer/javajdt/analyzer.go pkg/analyzer/javajdt/symbols_test.go pkg/analyzer/javajdt/edges_test.go pkg/analyzer/javajdt/analyzer_test.go` | 格式化 Java JDT 改动文件 | ✅ |
| 10 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...` | 编译验证 | ✅ |
| 11 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | 单测验证 | ❌ 首次失败：原 regex 不匹配 wildcard import `java.util.*`，`IMPORTS` 少 1 条 |
| 12 | `/usr/local/go/bin/gofmt -w pkg/analyzer/javajdt/imports.go` | 格式化 wildcard regex 修正 | ✅ |
| 13 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | 回归测试 | ✅ |
| 14 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...` | 最终编译验证 | ✅ |
| 15 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1` | 最终单测验证 | ✅ |
| 16 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...` | 最终静态检查 | ✅ |
| 17 | `git diff --stat && git diff -- pkg/analyzer/javajdt/symbols.go pkg/analyzer/javajdt/analyzer.go pkg/analyzer/javajdt/imports.go pkg/analyzer/javajdt/typehierarchy.go \| sed -n '1,260p'` | 人工复核核心实现 diff | ✅ 注意未跟踪新文件不会出现在 `git diff --stat`，后续用 `git status --short` 复核 |
| 18 | `git status --short` | 检查工作区改动范围 | ✅ 仅 Java JDT 实现、测试与任务文档改动 |
