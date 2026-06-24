# 03 方案设计

## 方案

新增 `DocWebSearchRun` 与 `DocWebSnapshot`，并在 doccreation service 中加入 `WebSearchAdapter` 与 `WebSnapshotFetcher` seam。

默认 adapter 使用 DuckDuckGo HTML 搜索作为无账号 fallback；测试使用 fake adapter/fetcher。Snapshot fetcher 使用标准库 HTTP client，带 SSRF guard、timeout、redirect 校验和 max body 限制。

## API

- `POST /doc-creation/plans/:id/web-search`
  - request：`query?`、`urls?`、`max_results?`、`snapshot?`
  - response：search run + snapshots
- `GET /doc-creation/web-snapshots/:id`
  - response：snapshot detail

## DLP 与审计

- query 输入先通过 `runAndPersistDLP(scope=web_search_query, mode=redact)`。
- adapter 只接收 redacted query。
- search run 记录 `dlp_scan_run_id`。
- snapshots 记录 URL、final URL、title、status、HTTP status、content type、content hash、excerpt、snapshot text。

## Plan JSON

每次 web search 完成后，把以下摘要追加到 `plan_json.web_search_runs`：

- run_id
- query_hash
- snapshot_ids
- created_at

## 回滚

- 可禁用 UI 按钮或将 plan `web_policy=off`。
- DB 表可保留不读。
- Adapter seam 可替换为 disabled adapter。
