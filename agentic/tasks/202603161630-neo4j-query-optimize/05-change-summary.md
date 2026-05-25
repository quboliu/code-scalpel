# 修改说明

## 改了什么
1. 补全 10 个缺失的 Neo4j 节点标签索引
2. 修复 insights summary 中 4 处 `startNode(r)` 反模式
3. 优化 writer 中 count/delete 查询使用 Entity 标签
4. 优化 schema 查询使用 Entity 标签

## 为什么这么改
- 缺失索引导致按标签查询时全表扫描
- `startNode(r)` 无法利用节点索引，大图场景下会扫描所有关系
- 无标签 `MATCH (n)` 扫描数据库中所有节点（包括非本系统创建的节点）

## 改动了哪些文件
- `pkg/graph/neo4j/client.go` — 索引定义（+10 个）、insights summary 查询（4 处）、schema 查询（2 处）
- `pkg/graph/neo4j/writer.go` — count/delete 查询（2 处）

## 配置/接口/数据变更
- 无接口变更
- 新增 10 个 Neo4j 索引（自动创建，IF NOT EXISTS）

## 回滚预案
- `git revert` 即可，多余索引不影响功能

## 已知限制
- 索引首次创建在大数据量下可能耗时数秒到数十秒
- `pkg/graph/neo4j` 包无单元测试，需部署后观察实际效果
