# 交付总结：拆出 core Document DTO 文件

## 变更说明

本次新增 `pkg/api/doccreation/dto_document.go`，把 core Document 协议 Module 从通用 DTO 文件中拆出，包括：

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

`PublishDraftRequest` 与 PublishedSpace response / mapper 继续保留在原文件，因为它们属于 Export to Space / Space 协议，后续应单独拆分。

文件尺寸变化：

- `dto.go` 从 300 行降到 233 行。
- `dto_responses.go` 从 248 行降到 180 行。
- `dto_requests.go` 从 105 行降到 82 行。
- 新增 `dto_document.go` 165 行。

## 架构结论

本次没有新增外部 Interface，也没有新增 Adapter；只是把 core Document request、response 与 mapper 归并到同一协议 Module。这样能提升 Locality：维护 Document CRUD / Revision 协议时不再需要在三个通用 DTO 文件之间跳转。

本轮遵守 `CONTEXT.md` 的命名约束：Draft 是 doc-creation API 历史别名，canonical 仍是 Document。本轮没有改变历史路由或业务语义。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本轮为纯布局重构，行为风险低。剩余重构压力仍在 `doccreation`：

1. 拆出 Export to Space / PublishedSpace DTO。
2. 拆出 Proposal / Plan / collaboration DTO。
3. 审视 `distill.go` 的 LLM 调用与模板写入 Locality。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
