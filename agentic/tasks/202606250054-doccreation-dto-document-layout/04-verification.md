# 验证记录：拆出 core Document DTO 文件

## 验证命令

| 命令 | 结果 |
| --- | --- |
| `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_document.go` | 通过 |
| `rg -n "CreateDocumentRequest|UpdateDocumentRequest|RecoverDraftRevisionRequest|ForkDraftFromRevisionRequest|PublishDraftRequest|DocumentResponse|DocumentItemResponse|SourceDocumentResponse|ListSourceDocumentsResponse|DocumentRevisionResponse|ListRevisionsResponse|toDocumentResponse|toDocumentItemResponse|toRevisionResponse|PublishedSpace" ...` | 通过，Document DTO 集中到 `dto_document.go`，Publish / Space export 未混入 |
| `wc -l pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_document.go` | 通过 |
| `go test -count=1 ./pkg/api/doccreation` | 通过 |
| `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| `go build ./cmd/server` | 通过 |
| `rm -f server && git diff --check` | 通过 |

## 验证结论

本轮为纯布局重构。`doccreation` 包测试通过，覆盖 Document mapper、Document service 和相关 handler 路径。更宽的 API 与 agent 包测试通过，server 构建通过，说明符号迁移没有影响 DLP、proposal、sources 或其他引用 Document response 的路径。

## 未执行项

本轮不涉及前端、数据库 schema、真实发布、真实 Space export 或线上部署，因此未做浏览器冒烟、数据库迁移验证和真实导出验证。
