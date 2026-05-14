# 命令与工具记录

## 文档信息

- Task ID: 202605140254-knowledge-graph-schema-review
- 日期: 2026-05-14

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `ls -la && git log --oneline -5` | 查看项目根目录与近期提交 | ✅ 成功 |
| 2 | `grep -ril "schema\|knowledge.graph\|neo4j\|graph" ...` | 定位图谱相关文件 | ✅ 找到 graph 相关包与前端模块 |
| 3 | `find . -type d \( -name graph -o -name "*kg*" ... \)` | 定位图谱相关目录 | ✅ 确认 `pkg/graph/neo4j` 为核心 |
| 4 | `ls -R pkg/api/graph pkg/graph` + `grep -ril "neo4j\|cypher"` | 梳理图谱包结构与 Neo4j 使用范围 | ✅ 成功 |
| 5 | `Read pkg/graph/neo4j/migration.go` | 阅读 schema 迁移机制 | ✅ 确认 3 个迁移版本 |
| 6 | `Read pkg/graph/neo4j/writer.go` | 阅读节点/边写入与映射逻辑 | ✅ 确认双标签、增量三阶段、类型映射 |
| 7 | `find proto -type f` + `grep ... client.go` | 定位 IR proto 与索引定义 | ✅ 成功 |
| 8 | `Read proto/ir/v1/analysis.proto` | 阅读 IR schema 定义 | ✅ 确认 18 NodeType / 32 EdgeType |
| 9 | `Read pkg/graph/neo4j/client.go (175-264)` | 阅读普通/全文/向量索引定义 | ✅ 成功 |
| 10 | `Read pkg/graph/neo4j/snapshot.go` | 阅读快照与时态 diff 逻辑 | ✅ 确认 content_hash 与 diff 实现 |
| 11 | `grep -n "project_id\|SET r" writer.go` + `grep MATCH analysis.go` | 核实边是否带 project_id、查询作用域 | ✅ 确认边未存 project_id |
| 12 | `grep -rn "CONSTRAINT" pkg/` | 核实是否存在唯一性约束 | ✅ 零结果,确认无 CONSTRAINT |
| 13 | `grep -n ... pkg/generation/embedder.go` | 核实 embedding 写入路径 | ✅ 成功 |
| 14 | `grep -rn "embedding IS NULL\|WriteEmbeddings" pkg/graph/neo4j/*.go` | 核实 embedding 失效逻辑 | ✅ 确认 modified 节点不重嵌入 |
| 15 | `date` + `ls docs/change/...` | 生成 task-id、查看模板与命名参考 | ✅ 成功 |
| 16 | `Read docs/change/202603100322-_template/05-delivery.md` | 参考交付文档模板格式 | ✅ 成功 |
