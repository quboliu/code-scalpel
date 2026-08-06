# 现状分析

## 当前实现位置

- `pkg/api/doccreation/service.go`
  - import `spaceapi`
  - `SpacePublisher` interface 使用 `spaceapi.PublishGeneratedMarkdownRequest`
  - `PublishDraftToSpace` 构造 `spaceapi.PublishGeneratedMarkdownRequest`
  - `mapSpacePublishError` 直接识别 `spaceapi` 错误
- `pkg/api/doccreation/service_test.go`
  - fake publisher 使用 `spaceapi.PublishGeneratedMarkdownRequest`
- `pkg/api/router.go`
  - 直接 `docCreationService.WithSpacePublisher(spaceService)`

## 关键路径

1. `PublishDraftToSpace` 选择 Document Revision 与 Proposal provenance。
2. service 组装 Export to Space 所需 path/content/visibility/metadata。
3. `SpacePublisher` 写入 Codeset Space。
4. service 将 Space 写入错误映射成 `doccreation` 错误，由 handler 转换 HTTP 状态。

## 已知问题

当前 seam 是浅 interface：

- `doccreation.Service` 必须知道 `space` module 的 request 类型。
- `doccreation.Service` 必须知道 `space` module 的错误枚举。
- fake publisher 测试也必须 import `spaceapi`，测试 surface 没有真正跟 service interface 对齐。

## 上下游影响

- 上游：`space.Service` 行为不变。
- 下游：handler response 与前端 JSON 不变。
- 收口后：`spaceapi` 依赖集中在 adapter 与 router 构造真实 service 的上下文。
