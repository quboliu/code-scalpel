# commands.md：v1.2 W7 Rust analyzer framework

> task-id：202605261221-v1.2-W7-rust-analyzer-framework

| # | 命令/工具 | 用途说明 | 执行结果 |
|---|---|---|---|
| 1 | `pwd && date +%Y%m%d%H%M && rg --files ...` | 确认工作目录、生成 task-id 时间前缀、盘点强制阅读文件 | ✅ |
| 2 | `sed -n '1,220p' CLAUDE.md` | 阅读工程纪律 | ✅ |
| 3 | `sed -n '1,220p' agentic/tasks/202605260930-v1.2-engine-swap-kickoff/03-design.md` | 阅读 W7-W12 Rust 路线 | ✅ |
| 4 | `sed -n '1,220p' docs/adr/0007-rust-engine-selection.md` | 阅读 rust-analyzer 选型 | ✅ |
| 5 | `sed -n ... pkg/analyzer/javajdt/... pkg/analyzer/lsp/... deployments/docker/worker-rust/Dockerfile` | 阅读 Java JDT 模板、共用 LSP client、worker-rust 镜像 | ✅ |
| 6 | `find agentic/tasks ... grep -E 'v1\\.2|W2|W3|java|analyzer'` | 查找实际 W2/W3 任务目录 | ✅；W2 实际目录为 `202605270000-v1.2-W2-analyzer-framework` |
| 7 | `sed -n ... agentic/tasks/202605270000-v1.2-W2-analyzer-framework/...` | 阅读 W2 框架文档 | ✅ |
| 8 | `sed -n ... pkg/analyzer/rustanalyzer/...` | 阅读当前 Rust analyzer stub | ✅ |
| 9 | `wc -l pkg/analyzer/javajdt/*.go && rg -n '^func Test...' pkg/analyzer/javajdt/*_test.go` | 补充盘点 Java JDT 全部文件与测试覆盖面 | ✅ |
| 10 | `mkdir -p agentic/tasks/202605261221-v1.2-W7-rust-analyzer-framework` | 创建任务目录 | ✅ |
| 11 | `apply_patch` | 新增 01/02/03 与 commands 初稿 | ✅ |
| 12 | `apply_patch` | 修改 `pkg/analyzer/rustanalyzer/analyzer.go`，新增 `ra_process.go` 与 `files.go` | ✅ |
| 13 | `apply_patch` | 重写 `pkg/analyzer/rustanalyzer/analyzer_test.go`，补 mock LSP 与空项目测试 | ✅ |
| 14 | `/usr/local/go/bin/gofmt -w pkg/analyzer/rustanalyzer` | 格式化 Rust analyzer 包 | ✅ |
| 15 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/rustanalyzer/... -count=1 -v` | Rust analyzer 包单测 | ✅ |
| 16 | `git diff -- pkg/analyzer/rustanalyzer agentic/tasks/202605261221-v1.2-W7-rust-analyzer-framework \| sed -n '1,260p'` | 检查改动范围 | ✅ |
| 17 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./...` | 全仓库 build 验证 | ✅ |
| 18 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./...` | 全仓库 vet 验证 | ✅ |
| 19 | `git status --short` | 查看 worktree 改动范围 | ✅ |
| 20 | `find agentic/tasks/202605261221-v1.2-W7-rust-analyzer-framework ... && find pkg/analyzer/rustanalyzer ...` | 确认任务文档与 Rust analyzer 文件落点 | ✅ |
| 21 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/rustanalyzer/... -count=1` | Rust analyzer 包单测复跑 | ✅ |
| 22 | `apply_patch` | 新增 04/05，更新 commands | ✅ |
| 23 | `git status --short` | 最终确认 worktree 改动范围 | ✅ |
| 24 | `echo 'W7 framework done'` | 按用户要求输出结束标记 | ✅ |
