# 现状分析：web search 文件职责分布

## 当前实现位置

核心文件为 `pkg/api/doccreation/web_search.go`，当前约 490 行，包含以下 Module：

- web search request/result/fetcher 类型。
- `WebSearchAdapter` 和 `WebSnapshotFetcher` seam。
- `DuckDuckGoWebSearchAdapter` Adapter 及 HTML 解析。
- `GuardedWebSnapshotFetcher` Adapter、HTTP client、redirect guard。
- `RunPlanWebSearch` / `GetWebSnapshot` / `webSearchResults` 业务编排。
- `appendWebSearchRunToPlanJSON` 持久化辅助逻辑。
- `validatePublicHTTPURL` / DNS 解析 / public IP 判定。
- HTML title/text 清洗、截断、hash、min helper。

## 关键路径

1. Handler 解析 `WebSearchPlanRequest`。
2. `Service.RunPlanWebSearch` 校验 Plan、执行 DLP redaction、创建 `DocWebSearchRun`。
3. `webSearchResults` 选择直接 URL 或 `WebSearchAdapter`。
4. 可选通过 `WebSnapshotFetcher` 抓取网页快照。
5. 持久化 `DocWebSnapshot`，并写回 PlanJSON 的 `web_search_runs`。

## 已有测试

`pkg/api/doccreation/service_web_test.go` 已覆盖：

- 查询敏感信息经 DLP redaction 后才传给搜索 Adapter。
- web policy off 时拒绝 web search。
- project discovery 不泄漏其他用户 private project。
- `validatePublicHTTPURL` 拒绝 localhost、private IP 和非 HTTP scheme。

## 问题

- `web_search.go` 的 Interface 与 Implementation 叠在一起：外部 HTTP Adapter 和 Plan 编排相互穿插。
- DuckDuckGo HTML 解析、URL guard 和 HTML 清洗是外部网页接入 Implementation，和 Plan 持久化的 Locality 不一致。
- 删除测试视角下的 Adapter seam 会让复杂度回到调用者，因此 seam 本身有价值；问题在于 seam 后面的 Implementation 需要从业务编排文件中移出。

## 上下游影响

- 上游 handler 不需要变化。
- 下游 models / database contract 不需要变化。
- fake Adapter / fake fetcher 测试仍通过原 Interface 注入。

## 结论

本轮适合做纯布局切片：保留 `web_search.go` 作为 Plan web search 编排 Module，把搜索 Adapter、snapshot fetcher、URL guard 和网页文本 helper 移到 `web_search_adapters.go`。这能提升 Locality，同时不改变外部 Interface。
