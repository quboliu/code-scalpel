# 方案设计：集中 core Document DTO Module

## 候选方案

### 方案 A：只移动 mapper

只从 `dto.go` 拆出 `toDocumentResponse`、`toDocumentItemResponse`、`toRevisionResponse`。

- 优点：改动较小。
- 缺点：request / response 仍分散，Locality 提升不完整。

### 方案 B：移动完整 core Document 协议分组

新增 `dto_document.go`，集中：

- `CreateDocumentRequest`
- `UpdateDocumentRequest`
- `RecoverDraftRevisionRequest`
- `ForkDraftFromRevisionRequest`
- `DocumentResponse`
- `DocumentItemResponse`
- `SourceDocumentResponse`
- `ListSourceDocumentsResponse`
- `DocumentRevisionResponse`
- `ListRevisionsResponse`
- `toDocumentResponse`
- `toDocumentItemResponse`
- `toRevisionResponse`

### 方案 C：连同 Publish / Space export DTO 一起移动

把 `PublishDraftRequest`、`PublishedSpaceItemResponse`、`PublishedSpaceRevisionResponse` 与 mapper 也一起移动。

- 优点：减少更多通用 DTO 文件内容。
- 缺点：会把 Document CRUD 与 Export to Space 混为一刀，语义边界不清。

## 最终方案

采用方案 B。它集中 core Document 协议 Module，同时保留 Space export 协议给后续独立切片。

## Module / Interface / Adapter 说明

- `dto_document.go` 是 core Document 协议 Module。
- Interface 是 request / response 类型、mapper 函数名和 JSON tag。
- Implementation 是 models 到 response 的字段映射、JSON fallback、时间和 UUID 格式化复用。
- 本轮不涉及 Adapter，也不新增 seam。
- 预期 Leverage：handler、service、测试继续使用原符号。
- 预期 Locality：Document CRUD / Revision 协议变化集中在一个文件。

## 实施切片

1. 创建任务文档。
2. 新增 `dto_document.go`，迁移 core Document request、response 和 mapper。
3. 从 `dto.go`、`dto_requests.go`、`dto_responses.go` 删除已迁移定义。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- 包名不变，迁移的符号仍在 `doccreation` 包内。
- JSON tag 不变。
- Handler、service、测试无需改调用点。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_document.go`
- `rg -n "CreateDocumentRequest|UpdateDocumentRequest|RecoverDraftRevisionRequest|ForkDraftFromRevisionRequest|DocumentResponse|DocumentItemResponse|SourceDocumentResponse|DocumentRevisionResponse|toDocumentResponse|toDocumentItemResponse|toRevisionResponse" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
