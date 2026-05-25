# 需求分析：Neo4j 查询与索引优化

## 需求背景
已知 bug（`bugs/neo4j-high-cpu-callgraph.md`）显示大调用图写入时 Neo4j CPU 高达 127%，分析卡在 ~70%。虽然 writer 已改为 UNWIND 批量写入，但索引覆盖不足、部分查询模式低效仍会导致性能问题。

## 目标
- 补全缺失的 Neo4j 索引，覆盖所有节点标签
- 优化 insights summary 查询中的 `startNode(r)` 反模式
- 优化 count/delete 查询使用 Entity 标签以利用索引
- 为高频查询场景添加 `project_id` 单属性索引

## 非目标
- 不改变 API 接口
- 不改变图数据模型
- 不改变前端

## 影响范围
- `pkg/graph/neo4j/client.go` — 索引定义 + insights summary 查询
- `pkg/graph/neo4j/writer.go` — count/delete 查询

## 风险点
- 索引创建在大数据量时可能耗时较长（但使用 IF NOT EXISTS 安全）
- 查询重写需确保语义等价

## 验收标准
1. 所有活跃节点标签（Method, File, Class 等）都有 `project_id` 索引
2. insights summary 不再使用 `startNode(r)` 模式
3. count/delete 使用 Entity 标签
4. `go build ./...` 编译通过
5. `go test ./pkg/graph/neo4j/...` 测试通过
