# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... pkg/api/router.go web/app/src/components/layout/top-navbar.tsx ...` | 读取 router、导航和模板相关代码 | 部分成功：一个未转义括号路径命令失败，随后用精确命令继续 |
| 2 | `rg -n "RegisterRoutes|NewHandler" pkg/api/router.go` | 定位 API handler wiring | 成功 |
| 3 | `mkdir -p agentic/tasks/202605302050-document-templates-management && cat > ...` | 写入 Stage 6 需求、现状、设计与命令记录 | 成功 |
| 4 | `apply_patch` | 新增 documenttemplate API 包、router wiring、前端 `/document-templates` 页面与导航入口 | 成功 |
| 5 | `/usr/local/go/bin/gofmt -w pkg/api/documenttemplate/dto.go pkg/api/documenttemplate/service.go pkg/api/documenttemplate/handler.go pkg/api/documenttemplate/service_test.go pkg/api/router.go` | 格式化 Stage 6 Go 变更 | 待记录 |
| 6 | `/usr/local/go/bin/go test ./pkg/api/documenttemplate ./pkg/api/doccreation` | 执行 Stage 6 后端测试 | 待记录 |
| 7 | `/usr/local/go/bin/go test ./pkg/api/documenttemplate ./pkg/api/doccreation` | 执行 Stage 6 后端测试 | 失败：sqlite AutoMigrate 不支持 PostgreSQL jsonb/default DDL |
| 8 | `apply_patch` | 将 documenttemplate service test 改为手工 sqlite schema | 成功 |
| 9 | `/usr/local/go/bin/gofmt -w pkg/api/documenttemplate/service_test.go && /usr/local/go/bin/go test ./pkg/api/documenttemplate ./pkg/api/doccreation` | 重新执行 Stage 6 后端测试 | 待记录 |
| 10 | `apply_patch` | 修正 sqlite memory DB 为每个测试唯一 DSN，避免表冲突 | 成功 |
| 11 | `/usr/local/go/bin/gofmt -w pkg/api/documenttemplate/service_test.go && /usr/local/go/bin/go test ./pkg/api/documenttemplate ./pkg/api/doccreation` | 重新执行 Stage 6 后端测试 | 待记录 |
| 12 | `cd web/app && npm exec -- tsc --noEmit` | 执行 Stage 6 前端 TypeScript 验证 | 待记录 |
| 13 | `/usr/local/go/bin/gofmt -w ...` | 格式化 Stage 6 Go 变更 | 成功 |
| 14 | `/usr/local/go/bin/go test ./pkg/api/documenttemplate ./pkg/api/doccreation` | 执行 Stage 6 后端测试 | 成功 |
| 15 | `cd web/app && npm exec -- tsc --noEmit` | 执行 Stage 6 前端 TypeScript 验证 | 成功 |
| 16 | `cat > agentic/tasks/202605302050-document-templates-management/{04-verification.md,05-delivery.md}` | 写入 Stage 6 验证与交付闭环文档 | 成功 |
