# 现状分析

## 当前实现位置

- `pkg/api/doccreation/dto.go`
  - import `spaceapi`
  - `PublishDraftResponse.SpaceItem` 使用 `spaceapi.SpaceItemResponse`
  - `PublishDraftResponse.SpaceRevision` 使用 `spaceapi.RevisionResponse`
- `pkg/api/doccreation/handler.go`
  - import `spaceapi`
  - `PublishDraft` handler 调用 `spaceapi.ToItemResponse` 与 `spaceapi.ToRevisionResponse`
- `pkg/api/doccreation/service.go`
  - 仍使用 `spaceapi.PublishGeneratedMarkdownRequest` 和 `spaceapi` errors；这属于写入 seam，本轮不动。

## 关键路径

1. 前端调用 `POST /doc-creation/drafts/:id/publish`。
2. handler 调用 `Service.PublishDraftToSpace`。
3. service 通过 `SpacePublisher` 把 Document markdown 写入 Codeset Space。
4. handler 返回 Document / Revision / Space item / Space revision。

## 已知问题

当前 `doccreation` 的 PublishDraft HTTP response 是浅 interface：

- handler 必须调用 `space` module 的 response mapper。
- dto 必须暴露 `space` module 的 Go response type。
- 删除 `space` response DTO 后，复杂度会重新散落到 `doccreation` handler，说明这块 mapper 应该由 `doccreation` 自己拥有。

## 上下游影响

- 上游：`space` module 的 service、DTO、route 不变。
- 下游：前端 `DocCreationPublishResponse` 使用 JSON 字段；只要 JSON shape 不变，下游无感。
- 剩余依赖：`doccreation` 仍有 `doccollection` response DTO 依赖，以及 `space` 写入 seam 依赖，后续单独处理。
