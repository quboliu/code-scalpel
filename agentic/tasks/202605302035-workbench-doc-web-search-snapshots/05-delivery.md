# 05 交付总结

本阶段已完成 Workbench Doc 联网搜索和外部网页快照校验基础闭环。

## 实施内容

- 新增 `DocWebSearchRun` / `DocWebSnapshot` 模型并加入 AutoMigrate。
- 新增 `WebSearchAdapter` 与 `WebSnapshotFetcher` seam。
- 默认 search adapter 使用 DuckDuckGo HTML fallback；测试使用 fake adapter。
- 默认 snapshot fetcher 提供 SSRF guard、redirect 校验、timeout、max body 限制和 SHA256 hash。
- 新增 `POST /doc-creation/plans/:id/web-search` 与 `GET /doc-creation/web-snapshots/:id`。
- Web search query 出站前强制走 DLP redaction。
- Workbench Doc UI 新增联网搜索与快照结果展示。
- 后端测试覆盖 redacted query、snapshot persistence、plan_json evidence 和 off-policy 拒绝。

## 验证结论

- `/usr/local/go/bin/go test ./pkg/dlp ./pkg/api/doccreation` 通过。
- `cd web/app && npm exec -- tsc --noEmit` 通过。

## 闭环状态

已闭环。下一阶段推进自动发现项目，把推荐结果写入 plan_json 并通过 trace/DLP 审计说明推荐依据。

## Review 后补充

Claude review 指出 SSRF 预检和实际拨号存在 DNS rebinding / TOCTOU 风险。已补充 guarded `Transport.DialContext`，实际拨号前解析并校验公网 IP，拨号绑定到校验后的 IP；补充 private/localhost/non-http 测试。
