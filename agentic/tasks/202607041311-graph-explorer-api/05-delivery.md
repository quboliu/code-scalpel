# 05 交付总结 — graph-explorer-api

## 变更说明

已完成 `03-design.md` 切片 1、2、3，新增六个只读 GET 端点并挂到 `/api/v1/projects/:id/graph` 前缀：

- `GET /graph/schema`
- `GET /graph/statistics`
- `GET /graph/search`
- `GET /graph/neighbors`
- `GET /graph/subgraph`
- `GET /graph/analysis/all-paths`

实现方式遵循既有 graph handler / Service / query seam 架构：handler 负责认证上下文、参数校验与错误响应；Service 负责项目可读性校验、参数硬钳位、DTO 映射与只读 seam 透传。没有新增写操作，没有修改既有端点路径与既有 DTO 字段，没有改 Neo4j schema 或 migration。

## 关键决策

- `neighbors` 保持 `SearchReader.Neighbors` 接口签名不变：Service 先取邻居 ID，再用 `GraphBrowseReader.SubgraphByEntityIDs` 补节点边详情，并在 Service 层执行方向、边类型和 `limit_per_node` 过滤。
- `SearchReader.Neighbors` 的 Neo4j 查询改为兼容旧 `n.id` 与公开 `elementId(n)` 入参，并按入参命名空间返回邻居 ID，避免探索器从 `/graph/search` 拿到 `element_id` 后无法展开，同时保留 RAG 使用旧 `n.id` 的兼容性。
- `schema` seam 当前返回文本；API 层仅解析既有文本输出，不扩展查询。
- `statistics` 的类型分布使用 `type/count`，schema 的 label / relationship 分布使用 `name/count`。

## 验证结果

- `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/api/graph/... ./pkg/graph/...`：通过。
- `GOCACHE=/tmp/code-scalpel-go-build go build ./...`：通过。
- 首次不带 `GOCACHE` 的测试失败原因是沙箱禁止写 `/home/.../.cache/go-build`，已在 `commands.md` 记录。

## 闭环结论

本轮切片 1、2、3 已闭环，满足六个只读端点、Service seam 透传、服务端钳位、memstore fake 单测与本地构建/测试验证要求。切片 4 `/graph/query` 限流未做，按设计留给后续处理。
