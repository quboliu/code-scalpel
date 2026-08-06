# 05 交付总结

## 文档信息

- Task ID: 202606241450-raw-query-dto-ownership
- 需求标题: 收口 Raw readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 任务目标

把 `query.RawReader` 从 `neo4jclient.CypherQueryResult` 迁移到 query-owned DTO，继续收口 graph readmodel seam 的 DTO ownership，同时保持 Raw Cypher 查询、agent typed result 和 QA panels 行为不变。

## 2. 实施内容

- 在 `pkg/graph/query` 新增 `CypherQueryResult`。
- 将 `RawReader.RawCypher` 返回类型改为 `*query.CypherQueryResult`。
- 在 `neo4jstore.RawAdapter` 中增加 `mapCypherQueryResult`，把 Neo4j storage DTO 映射到 query DTO。
- 将 `RawFake` 改为 query DTO 签名，继续返回 `query.ErrRawUnsupported`。
- 将 API graph service 的 `rawCypher`、unified QA panels 的 typed result 断言迁移到 query DTO。
- 更新 unified QA panel 测试中的 Cypher result fixture。
- 补充 Raw adapter mapping 单测。

## 3. 验证结果

已通过：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools
go test -count=1 ./pkg/api/... ./pkg/agent/...
go build ./cmd/server
git diff --check
```

静态搜索确认：

- `neo4jclient.CypherQueryResult` 只剩在 Neo4j Raw adapter 和 adapter 单测中。

## 4. 未处理范围

- GraphBrowse / Knowledge / Insight / CodeDisplay / MapGeo 等剩余 DTO ownership 泄漏点未在本轮处理。
- Dependabot 安全告警按前序决策暂不处理。
- 未启动服务做人工 HTTP 冒烟。

## 5. 闭环结论

本任务已闭环。Raw Cypher readmodel seam 的 interface 现在由 `pkg/graph/query` 自己拥有 DTO；Neo4j DTO 仅在 adapter 内部出现。行为层面，HTTP Cypher response 和 unified QA panels 的 cypher/graph 回填 contract 保持不变。
