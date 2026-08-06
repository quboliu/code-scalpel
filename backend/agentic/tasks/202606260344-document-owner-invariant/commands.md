# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' /home/quboliu/.agents/skills/diagnose/SKILL.md` | 读取 diagnose skill，按复现-假设-修复-验证流程处理 bug | 成功 |
| 2 | `rg -n "Document owner\|owner_id\|doc-collection\|document collection\|ADR 0019\|文档" docs internal pkg README.md CONTEXT.md AGENTS.md CLAUDE.md` | 查文档资产模型与 ADR 0019 语义 | 成功 |
| 3 | `docker compose -f deployments/docker-compose.yml --env-file deployments/.env exec -T postgres psql -U code_scalpel -d code_scalpel ...` | 初次尝试查询当前数据库坏数据 | 失败，角色 `code_scalpel` 不存在 |
| 4 | `docker compose -f deployments/docker-compose.yml --env-file deployments/.env exec -T postgres psql -U postgres -d codescalpel ...` | 查询迁移前坏数据数量 | 成功，`zero_owner=10` |
| 5 | `gofmt -w internal/models/document.go internal/models/document_test.go internal/bootstrap/migrate_markdown_templates.go internal/bootstrap/migrate_markdown_templates_test.go internal/bootstrap/assetcore/step03_document_owner_visibility.go internal/bootstrap/assetcore/step08_document_asset_invariants.go internal/bootstrap/assetcore/step08_document_asset_invariants_test.go` | 格式化代码与测试 | 成功 |
| 6 | `go test ./internal/models ./internal/bootstrap ./internal/bootstrap/assetcore ./pkg/api/doccollection` | 验证模型、seed、资产迁移、文档集合 API | 通过 |
| 7 | `go test ./pkg/api/doccreation ./pkg/api/market ./pkg/api/space ./pkg/api/studio ./pkg/api/generation` | 验证模型 guard 未破坏相关 Document 创建路径 | 通过 |
| 8 | `docker compose -f deployments/docker-compose.yml --env-file deployments/.env up -d --build server` | 重建并启动后端 server，使新 assetcore 迁移执行 | 成功 |
| 9 | `docker compose -f deployments/docker-compose.yml --env-file deployments/.env ps server postgres` | 检查 server/postgres 状态 | 成功，server healthy |
| 10 | `docker compose -f deployments/docker-compose.yml --env-file deployments/.env logs --tail=120 server` | 检查 server 启动日志 | 成功，无 assetcore 启动失败 |
| 11 | `docker compose -f deployments/docker-compose.yml --env-file deployments/.env exec -T postgres psql -U postgres -d codescalpel ...` | 验证迁移后坏数据与约束 | 成功，`zero_owner=0`，三条 CHECK 约束存在 |
| 12 | `curl` 登录并请求 `/api/v1/document-collections/:id/documents` 与 `/api/v1/documents/:id` | 验证列表与详情 API | 成功，详情 HTTP 200 |
| 13 | `node` + `puppeteer-core` | 浏览器打开 `http://192.168.67.3:3000/doc-collections/<documentId>` 并检查页面/网络/console | 成功，无无权限提示，无 4xx |
| 14 | `go test ./...` | 后端全量回归测试 | 通过 |

