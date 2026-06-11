# 验证记录

## 已执行

- `GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/doccollection/... ./pkg/api/doccreation/...`
  - 结果：通过。
  - 摘要：`assetcore`、`doccollection`、`doccreation` 均 `ok`。
- `rg -n "created_by = \\?|dc\\.owner_id|JOIN document_collections|document_collections dc|document_collections AS c|c\\.owner_id|collection\\.owner_id" pkg/api/doccollection pkg/api/doccreation`
  - 结果：无匹配。
- `rg -n "JOIN document_collections|document_collections dc|document_collections AS c" pkg/api/doccollection pkg/api/doccreation`
  - 结果：无匹配。
- `rg -n "created_by" pkg/api/doccollection pkg/api/doccreation`
  - 结果：仅剩 DTO、测试 DDL/seed、审计字段断言；无 `created_by = ?` 鉴权谓词。

## 未通过

- `GOCACHE=/tmp/go-build go build ./...`
  - 结果：失败。
  - 阻塞 1：`pkg/api/studio/service.go:200:9: row.PublishedVersionNo undefined`。这是并行 S3 diagram 侧模型漂移，文件不在本片允许足迹内。
  - 阻塞 2：`internal/bootstrap/migrate_markdown_templates.go:115:3: unknown field Visibility in struct literal of type models.DocumentCollection`。该文件不在本片允许足迹内；若严格遵守足迹边界，不能擅自修改。
- `GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/doccollection/... ./pkg/api/doccreation/...`
  - 结果：失败；停在同两个 `go build` 编译错误，未进入 `go test`。

## 说明

首次测试未进入代码，因默认 Go cache 位于只读 home 目录失败；随后使用 `GOCACHE=/tmp/go-build` 完成验证。
