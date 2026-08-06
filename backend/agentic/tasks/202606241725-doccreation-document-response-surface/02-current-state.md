# 现状分析

## 当前实现位置

- `pkg/api/doccreation/dto.go`
  - import `doccollectionapi`
  - `DocumentResponse.Document` 使用 `doccollectionapi.DocumentResponse`
  - `toDocumentResponse` 调用 `doccollectionapi.ToDocumentResponse`
- `pkg/api/doccreation/handler.go`
  - import `doccollectionapi`
  - `listDocuments` 直接构造 `[]doccollectionapi.DocumentResponse`

## 关键路径

1. 前端调用 `/doc-creation/drafts` 或 `/doc-creation/documents` 列表。
2. handler 调用 `Service.ListDocuments`。
3. handler 把 `models.Document` 映射为 response。
4. 创建、读取、更新、recover、fork、publish 等路径通过 `toDocumentResponse` 返回 wrapper response。

## 已知问题

当前 Document response 是浅 interface：

- `doccreation` handler/dto 必须知道 `doccollection` 的 Go response type。
- 删除 `doccollection` response mapper 后，复杂度会重新散落到 `doccreation`，说明这块 mapper 应该由 `doccreation` 自己拥有。
- Workbench Doc 与 `/doc-collections` 是两个不同 surface，共享数据库模型即可，不需要共享 Go response interface。

## 上下游影响

- 上游：`doccollection` module 不变。
- 下游：前端使用 JSON 字段；只要 JSON shape 不变，下游无感。
- 剩余依赖：本切片完成后，`doccreation` 的 HTTP response 表面对 `diagramset` / `space` / `doccollection` 的直接 Go DTO 依赖应基本清空；后续可继续收 service 写入 seam。
