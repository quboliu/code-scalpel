# 方案设计

## 候选方案

### 方案 A：在 `doccreation` 复制 Document item response DTO 与 mapper

优点：handler/dto 脱离 `doccollection` response Go interface；外部 JSON 不变；切片小。

缺点：字段重复，需要本地测试守住兼容性。

### 方案 B：type alias 包装 `doccollection` response DTO

优点：改动最小。

缺点：Go interface 仍依赖 `doccollection`，没有真正加深 module。

## 最终方案

采用方案 A，只覆盖当前 `doccollection.ToDocumentResponse` 已经返回的 JSON shape。

新增 doccreation-local response 类型：

- `DocumentItemResponse`

新增 mapper：

- `toDocumentItemResponse(*models.Document) DocumentItemResponse`

修改：

- `DocumentResponse.Document` 改为 `DocumentItemResponse`
- `toDocumentResponse` 调用本地 mapper
- `listDocuments` 返回 `[]DocumentItemResponse`

## 实施切片

1. 在 `dto.go` 定义本地 `DocumentItemResponse`。
2. 新增 `toDocumentItemResponse`，字段对齐 `doccollection.ToDocumentResponse`。
3. 修改 `DocumentResponse` 和 `listDocuments`。
4. 移除 `dto.go` / `handler.go` 的 `doccollectionapi` import。
5. 补 mapper 单元测试，覆盖 parent/published/source space id、JSON fallback、has_unpublished_changes 默认语义。
6. 跑局部与宽回归。

## 接口与数据结构变更

- Go 内部 DTO 类型变化。
- HTTP JSON 不变。
- 数据库 schema 不变。

## 兼容性

- `document` 字段继续包含原有 JSON tag。
- `drafts` / `documents` list response 的 item JSON 不变。
- 前端 `DocCreationDocumentResponse` / `DocumentItem` 无需修改。

## 回滚方案

- `DocumentResponse.Document` 改回 `doccollectionapi.DocumentResponse`。
- `toDocumentResponse` 与 `listDocuments` 改回调用 `doccollectionapi.ToDocumentResponse`。
- 删除本地 mapper 测试。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- `rg` 确认 `handler.go` / `dto.go` 不再 import doccollection response mapper。
