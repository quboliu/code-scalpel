# 04 验证说明 — graph-explorer-api

## 验证范围

本轮验证覆盖 `03-design.md` 的切片 1、2、3：六个只读 GET 端点、Service 薄透传、参数钳位、handler 错误路径与 memstore fake 单测。切片 4 的 `/graph/query` 限流不在本轮范围内。

## 自动化验证

1. `go test ./pkg/api/graph/... ./pkg/graph/...`
   - 首次直接执行失败：Go 默认 build cache 写入 `/home/quboliu/.cache/go-build`，当前沙箱只读。
   - 处理方式：改用 `GOCACHE=/tmp/code-scalpel-go-build`，不写仓库外持久目录。

2. `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/api/graph/... ./pkg/graph/...`
   - 结果：通过。
   - 覆盖包：`pkg/api/graph`、`pkg/graph/layout`、`pkg/graph/maptile`、`pkg/graph/neo4j`、`pkg/graph/query/memstore`、`pkg/graph/query/neo4jstore`、`pkg/graph/readmodel`、`pkg/graph/vocabulary`。

3. `GOCACHE=/tmp/code-scalpel-go-build go build ./...`
   - 结果：通过。

## 单测覆盖点

- `/graph/schema`：解析既有文本 schema 为 `labels`、`relationship_types`、`property_keys`；关系类型同名计数聚合。
- `/graph/statistics`：透传 `InsightReader.GraphStatistics`，派生 `density` 与 `avg_degree`，类型分布使用 `type/count`。
- `/graph/search`：`q` 最短 2 字符校验，`limit` 钳到 50，响应对齐 catalog item 样式。
- `/graph/neighbors`：`ids` 钳到 50，`limit_per_node` 钳到 100，方向和边类型过滤，`truncated` 可观察。
- `/graph/subgraph`：`ids` 钳到 200，透传 `SubgraphByEntityIDs`。
- `/graph/analysis/all-paths`：`max_depth` 钳到 10，`limit` 钳到 50，响应 `paths/truncated`。
- 六个端点均覆盖项目归属失败返回 403；读模型缺失返回 503；典型参数错误返回 400。

## 未执行项

- 未执行 live curl、Docker、部署验证；用户明确禁止触碰 Docker / live 服务 / deployments。
- 未执行 git commit / git push；用户明确要求 review 后再提交。
