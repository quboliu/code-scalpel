# commands.md — 执行命令记录

task: 202606012200-phase-c2-promote

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|------|-----------|----------|----------|
| 1 | Read `agentic/tasks/202606012200-phase-c2-promote/03-design.md` | 读取设计文档（在主仓库查找，不存在，按指令直接实施） | 文件不存在，按 sub-agent 指令实施 |
| 2 | Read `internal/models/document.go` | 确认现有 Document 模型字段 | 读取成功 |
| 3 | Read `internal/models/project_space.go` | 确认 ProjectSpaceItem 字段与常量 | 读取成功 |
| 4 | Read `internal/bootstrap/migrate_diagram_fork.go` | 了解幂等迁移范式 | 读取成功 |
| 5 | Read `pkg/api/doccollection/service.go` | 了解现有 Document 建立、EnsureDefaultCollection 逻辑 | 读取成功 |
| 6 | Read `pkg/api/space/service.go` | 了解 ListMyFiles、GetContent 等已有方法 | 读取成功 |
| 7 | Read `pkg/api/space/handler.go` | 了解路由注册与 ErrorResponse 模式 | 读取成功 |
| 8 | Read `pkg/api/router.go` | 确认服务装配位置 | 读取成功 |
| 9 | Read `pkg/api/doccollection/dto.go` | 确认 ToDocumentResponse、DocumentResponse | 读取成功 |
| 10 | Read `pkg/api/space/service_my_files_test.go` | 了解测试风格（glebarez/sqlite 内存库） | 读取成功 |
| 11 | Edit `internal/models/document.go` | 加 SourceSpaceItemID 字段 | 成功 |
| 12 | Write `internal/bootstrap/migrate_document_source_space_item.go` | 新建幂等迁移 | 成功 |
| 13 | Edit `cmd/server/main.go` | 注册迁移调用 | 成功 |
| 14 | Edit `pkg/api/doccollection/service.go` | 加 CreateFromSpaceFile 方法 | 成功 |
| 15 | Edit `pkg/api/space/service.go` | 加 DocCollectionPromoter 接口、docPromoter 字段、WithDocPromoter、PromoteFile | 成功 |
| 16 | Edit `pkg/api/space/dto.go` | 加 PromotedDocumentResponse + ToPromotedDocumentResponse | 成功 |
| 17 | Edit `pkg/api/space/handler.go` | 加 /my-files/:itemId/promote 路由 + PromoteFile handler | 成功 |
| 18 | Edit `pkg/api/router.go` | 注入 WithDocPromoter | 成功 |
| 19 | `go build ./...` | 验证编译 | 通过，0 错误 |
| 20 | Write `pkg/api/space/service_promote_test.go` | 新建 3 个单测 | 成功 |
| 21 | `go test ./pkg/api/space/ ./pkg/api/doccollection/ -run TestPromoteFile -v` | 跑新单测 | PASS |
| 22 | Edit `pkg/api/doccollection/service_test.go` | 补 source_space_item_id 列到测试 DDL | 成功 |
| 23 | `go test ./pkg/api/space/ ./pkg/api/doccollection/` | 全部包测试 | ok（0 失败） |
| 24 | Edit `web/app/src/lib/api.ts` | 加 api.space.promoteFile | 成功 |
| 25 | Edit `web/app/src/lib/i18n.tsx` | 加 3 个 assets.promote* 键（中英） | 成功 |
| 26 | Edit `web/app/src/app/(dashboard)/doc-collections/page.tsx` | SpaceFilesSection 加提升按钮 | 成功 |
| 27 | `npm ci` in web/app | 安装前端依赖 | 成功 |
| 28 | `npx tsc --noEmit` in web/app | TypeScript 类型检查 | 通过，0 错误 |
