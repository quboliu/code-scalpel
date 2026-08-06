# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `mkdir -p agentic/tasks/202605302035-workbench-doc-web-search-snapshots && cat > ...` | 写入 Stage 3 需求、现状、设计与命令记录 | 成功 |
| 2 | `apply_patch` | 新增 web search/snapshot 模型、AutoMigrate、DTO、handler、service seam、默认 adapter/fetcher、测试与前端入口 | 成功 |
| 3 | `/usr/local/go/bin/gofmt -w internal/models/doc_web.go internal/models/dlp.go cmd/server/main.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go pkg/api/doccreation/web_search.go` | 格式化 Stage 3 Go 变更 | 待记录 |
| 4 | `/usr/local/go/bin/go test ./pkg/dlp ./pkg/api/doccreation` | 执行 Stage 3 后端测试 | 待记录 |
| 5 | `cd web/app && npm exec -- tsc --noEmit` | 执行 Stage 3 前端 TypeScript 验证 | 待记录 |
| 6 | `/usr/local/go/bin/gofmt -w ...` | 格式化 Stage 3 Go 变更 | 成功 |
| 7 | `/usr/local/go/bin/go test ./pkg/dlp ./pkg/api/doccreation` | 执行 Stage 3 后端测试 | 成功 |
| 8 | `cd web/app && npm exec -- tsc --noEmit` | 执行 Stage 3 前端 TypeScript 验证 | 成功 |
| 9 | `cat > agentic/tasks/202605302035-workbench-doc-web-search-snapshots/{04-verification.md,05-delivery.md}` | 写入 Stage 3 验证与交付闭环文档 | 成功 |
