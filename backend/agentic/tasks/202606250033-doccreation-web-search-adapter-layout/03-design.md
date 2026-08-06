# 方案设计：拆出 web search 外部接入 Implementation

## 候选方案

### 方案 A：只拆 DuckDuckGo Adapter

把 `DuckDuckGoWebSearchAdapter` 和 HTML 解析移出，snapshot fetcher 和 URL guard 留在 `web_search.go`。

- 优点：改动最小。
- 缺点：外部 HTTP 细节仍分散，Locality 提升有限。

### 方案 B：拆出完整外部接入文件

新增 `web_search_adapters.go`，集中放置：

- `WebSearchRequest`
- `WebSearchResult`
- `WebSearchAdapter`
- `WebSnapshotFetcher`
- `FetchedWebSnapshot`
- `DuckDuckGoWebSearchAdapter`
- `GuardedWebSnapshotFetcher`
- DuckDuckGo HTML 解析
- URL guard / guarded dial
- HTML title/text 清洗、截断、hash、min helper
- web max results / snapshot size 常量

`web_search.go` 保留：

- `RunPlanWebSearch`
- `GetWebSnapshot`
- `webSearchResults`
- `appendWebSearchRunToPlanJSON`

### 方案 C：进一步拆成 search、fetcher、guard 三个文件

拆为 `web_search_adapter.go`、`web_snapshot_fetcher.go`、`web_url_guard.go`。

- 优点：文件更细。
- 缺点：本轮会产生过多小文件，seam 并未变深，反而增加查找成本。

## 最终方案

采用方案 B。它在一次小切片内把外部网页接入 Implementation 集中起来，同时避免过度拆分。

## Module / Interface / Adapter 说明

- `Service.RunPlanWebSearch` 是业务编排 Module，Interface 是 Plan web search 的服务方法。
- `WebSearchAdapter` 与 `WebSnapshotFetcher` 是已有 seam，测试中已有 fake Adapter，生产中有 DuckDuckGo 和 Guarded fetcher Adapter。
- 本轮不新增 seam，只调整 Implementation 的文件归属。
- 预期 Leverage：调用者和测试仍使用原 Interface。
- 预期 Locality：搜索供应商、网页抓取、SSRF guard、HTML 清洗集中到 `web_search_adapters.go`。

## 实施切片

1. 创建任务文档和命令记录。
2. 新增 `web_search_adapters.go`，迁移外部接入相关类型和 helper。
3. 精简 `web_search.go` imports，只保留业务编排需要的依赖。
4. 运行 gofmt、测试、构建和 diff 检查。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- Go 包名不变，迁移的符号仍在 `doccreation` 包内。
- handler、测试、Service 初始化无需改调用点。
- JSON contract 和数据库 schema 不变。

## 回滚方案

本切片为纯布局重构，可通过 revert 本 commit 回到单文件实现。由于不改 schema 和 contract，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/web_search.go pkg/api/doccreation/web_search_adapters.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
