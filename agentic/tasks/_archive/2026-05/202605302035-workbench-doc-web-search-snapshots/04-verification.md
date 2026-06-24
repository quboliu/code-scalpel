# 04 验证

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w internal/models/doc_web.go internal/models/dlp.go cmd/server/main.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go pkg/api/doccreation/web_search.go` | 通过 |
| 后端测试 | `/usr/local/go/bin/go test ./pkg/dlp ./pkg/api/doccreation` | 通过 |
| 前端 TypeScript | `cd web/app && npm exec -- tsc --noEmit` | 通过 |

## 覆盖结论

- 新增 `doc_web_search_runs` / `doc_web_snapshots` AutoMigrate 模型。
- `POST /doc-creation/plans/:id/web-search` 会拒绝 `web_policy=off` 的 plan。
- Query 出站前会创建 DLP scan run，并只把 redacted query 传给 search adapter。
- Search run 不保存 raw sensitive query。
- Snapshot 保存 URL、final URL、HTTP status、content type、SHA256、excerpt、snapshot text、fetched_at。
- Plan JSON 会追加 `web_search_runs`，记录 run ID 和 snapshot IDs。
- 前端 Workbench Doc 新增“联网搜索与快照”面板。

## 剩余风险

- 默认 DuckDuckGo HTML adapter 是无账号 fallback，生产环境建议替换成明确 SLA 的 search provider adapter。
- robots/copyright policy 尚未做管理后台；当前通过 hash、excerpt 和 snapshot text 提供可重放证据基础。
