# commands.md — 202607042228-graph-explorer-support

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `curl -w %{time_total}` ×3 打 /graph/search | 时延取证 | 1.44-1.55s，坐实 CONTAINS 全扫慢 |
| 2 | grep entity_fulltext / community_id 索引与写入类型 | 确认全文索引已存在、community_id 为 string（复合索引可命中） | 成功 |
| 3 | 实施：SearchEntities 全文优先+兜底；GetCommunityMembers + seam/adapter/fake + service/handler/路由 + 单测 | 两项配套 | 成功 |
| 4 | `gofmt`、`go build ./...`、`go test ./pkg/api/graph/... ./pkg/graph/...` | 构建与单测 | 全部通过 |
| 5 | ff-merge 至 feat/studio-nodes + `docker compose build server && up -d` + curl 复验 | 部署与验证 | （见 05） |
