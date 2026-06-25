# 交付总结：拆出 web search 外部接入文件

## 变更说明

本次新增 `pkg/api/doccreation/web_search_adapters.go`，把 web search 的外部网页接入 Implementation 从 `web_search.go` 中拆出，包括：

- `WebSearchRequest`
- `WebSearchResult`
- `WebSearchAdapter`
- `WebSnapshotFetcher`
- `FetchedWebSnapshot`
- `DuckDuckGoWebSearchAdapter`
- `GuardedWebSnapshotFetcher`
- DuckDuckGo HTML 解析
- URL guard / guarded dial / public IP 校验
- HTML title/text 清洗、截断、hash 和 max results helper

`web_search.go` 保留 Plan web search 业务编排：

- `RunPlanWebSearch`
- `GetWebSnapshot`
- `webSearchResults`
- `appendWebSearchRunToPlanJSON`

文件尺寸变化：

- `web_search.go` 从 490 行降到 199 行。
- 新增 `web_search_adapters.go` 298 行。

## 架构结论

本次没有新增外部 Interface，也没有改变 Adapter seam；只是把已有 seam 后面的外部 HTTP / HTML / URL guard Implementation 集中到独立文件。这样能提升 Locality：维护 Plan web search 编排时不再穿过网页抓取细节，维护 DuckDuckGo、snapshot fetcher 或 SSRF 防护时也有集中的入口。

从 deletion test 看，`WebSearchAdapter` 和 `WebSnapshotFetcher` 不是浅 pass-through：删除它们会让 fake 测试和生产外部接入复杂度回流到 `Service.RunPlanWebSearch`。因此本轮保留 seam，只调整 Implementation 归属。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本轮为纯布局重构，行为风险低。剩余重构压力仍在 `doccreation`：

1. 继续拆 `dto.go` / `dto_responses.go` 中的 diagram asset、template / paradigm DTO。
2. 继续审视 `distill.go` 的模板写入和 LLM 调用 Locality。
3. 后续再进入更深层的 Module / Interface 重塑，而不是只做文件搬家。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
