# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' docs/adr/0019-unified-asset-core.md` | 阅读 ADR 0019 | 成功 |
| 2 | `sed -n '1,260p' agentic/tasks/202606110845-m1-asset-core-adr/03-design.md` | 阅读 M1 执行单 | 成功 |
| 3 | `find internal/bootstrap/assetcore -maxdepth 2 -type f \| sort` | 查看 S1 assetcore 文件 | 成功 |
| 4 | `rg -n "created_by|owner_id|visibility|document_collections|DocumentCollection|collection" pkg/api/doccollection pkg/api/doccreation` | 盘点受影响调用点 | 成功 |
| 5 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功：202606110931 |
| 6 | `gofmt -w ...` | 格式化本片 Go 文件 | 成功 |
| 7 | `go test ./internal/bootstrap/assetcore/... ./pkg/api/doccollection/... ./pkg/api/doccreation/...` | 初次执行相关包测试 | 失败：默认 Go build cache 在只读 home 目录 |
| 8 | `GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/doccollection/... ./pkg/api/doccreation/...` | 执行相关包测试 | 失败一次后修复 fixture；最终通过 |
| 9 | `GOCACHE=/tmp/go-build go build ./...` | 执行用户指定全仓构建 | 失败：`pkg/api/studio/service.go` 与 `internal/bootstrap/migrate_markdown_templates.go` 越界文件阻塞 |
| 10 | `rg -n "created_by = \\?|dc\\.owner_id|JOIN document_collections|document_collections dc|document_collections AS c|c\\.owner_id|collection\\.owner_id" pkg/api/doccollection pkg/api/doccreation` | 检查鉴权谓词残留 | 成功：无匹配 |
| 11 | `rg -n "created_by" pkg/api/doccollection pkg/api/doccreation` | 确认 `created_by` 剩余用途 | 成功：仅 DTO、测试 DDL/seed、审计字段 |
| 12 | `rg -n "JOIN document_collections|document_collections dc|document_collections AS c" pkg/api/doccollection pkg/api/doccreation` | 检查 collection JOIN 残留 | 成功：无匹配 |
| 13 | `GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/doccollection/... ./pkg/api/doccreation/...` | 执行等价组合门禁 | 失败：停在同两个越界 `go build` 编译错误，未进入测试 |
