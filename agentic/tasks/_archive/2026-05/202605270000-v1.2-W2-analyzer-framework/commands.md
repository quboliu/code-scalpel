# commands.md：W2 framework

> task-id：202605270000-v1.2-W2-analyzer-framework

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 文档 | 落盘 design | ✅ |
| 2 | `sed -n ... agentic/tasks/202605270000-v1.2-W2-analyzer-framework/{03-design.md,01-requirements.md,02-current-state.md}` | 按要求读取设计、需求、现状 | ✅ |
| 3 | `sed -n ... pkg/analyzer/analyzer.go pkg/analyzer/registry.go internal/config/config.go pkg/analyzer/spike/lsp_smoke.go deployments/docker/worker-java/Dockerfile` | 读取现有接口、注册表、配置、spike 与 Dockerfile | ✅ |
| 4 | `rg --files pkg/analyzer internal/config agentic/tasks/202605270000-v1.2-W2-analyzer-framework \| sort` | 盘点相关文件 | ✅ |
| 5 | `apply_patch` | 新增 LSP client/protocol/mock tests、Java/Rust analyzer、router/config flags，更新 Dockerfile，删除 spike | ✅ |
| 6 | `gofmt -w ...` | 格式化 Go 文件 | ❌ 本机 PATH 无 `gofmt` |
| 7 | `/usr/local/go/bin/gofmt -w pkg/analyzer/lsp pkg/analyzer/javajdt pkg/analyzer/rustanalyzer pkg/analyzer/router.go pkg/analyzer/router_test.go internal/config/config.go internal/config/config_test.go` | 使用显式 Go 工具路径格式化 | ✅；之后收回 `internal/config/config.go` 无关对齐 diff |
| 8 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/...` | 必跑构建验证 | ✅ |
| 9 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/lsp/... ./pkg/analyzer/javajdt/... ./pkg/analyzer/rustanalyzer/... -v -count=1` | 必跑单测验证 | ✅ |
| 10 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/...` | 必跑 vet 验证 | ✅ |
| 11 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer -v -count=1` | router 单测验证 | ✅ |
| 12 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./internal/config -v -count=1` | config flag 单测验证 | ✅ |
| 13 | `find pkg/analyzer/spike -maxdepth 2 -type f 2>/dev/null || true` | 确认 spike 目录无残留文件 | ✅ |
| 14 | `rg -n "pkg/analyzer/spike\|lsp_smoke\|snapshots/latest" deployments pkg agentic/tasks/202605270000-v1.2-W2-analyzer-framework` | 查找删除 spike 后的代码/镜像残留引用 | ✅；发现 `worker-rust` CMD 仍引用旧入口 |
| 15 | `apply_patch` | 更新 `worker-rust` CMD，避免引用已删除 spike 入口；更新 04/05/commands | ✅ |
| 16 | `rg -n "pkg/analyzer/spike\|lsp_smoke\|snapshots/latest" deployments pkg` | 确认代码与 Dockerfile 不再引用 spike 入口或 snapshots/latest | ✅ 无匹配 |
| 17 | `apply_patch` + `/usr/local/go/bin/gofmt -w pkg/analyzer/lsp` | 协议层改用 `bytes.NewReader`，减少 body 解析转换 | ✅ |
| 18 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/...` / `go test ./pkg/analyzer/lsp/... ./pkg/analyzer/javajdt/... ./pkg/analyzer/rustanalyzer/... -v -count=1` / `go vet ./pkg/analyzer/...` | 最终必跑验证复跑 | ✅ |
| 19 | `git add ... && git status --short` | 按仓库规则准备提交 | ❌ `.git/worktrees/v1.2-W2.gpt55h/index.lock` 位于只读文件系统，无法写入 git index |
