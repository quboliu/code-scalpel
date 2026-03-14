# 02 现状分析

## 文档信息

- Task ID: `202603100658-graph-insights-group-aggregation-optimization`
- 需求标题: 图谱洞察分组聚合查询二阶段优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

- Neo4j 洞察查询:
  - [client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go)

## 2. 当前实现机制

- 热点库:
  - 先按 `Package` 分库
  - 再 `collect(DISTINCT member)`
  - 再两次 `UNWIND + OPTIONAL MATCH`
- 热点包:
  - 与热点库类似
- 热点文件:
  - 先按文件聚合实体
  - 再两次 `UNWIND + OPTIONAL MATCH`

## 3. 当前问题

- 这三类查询都会产生较重的中间集合
- 对大项目来说，`collect -> unwind -> 回查边` 的代价较高
- 其本质是在实时模拟“分组后的入度/出度统计”

## 4. 可优化方向

- 实体数量:
  - 单独统计 group -> entity_count
- 入/出调用与引用:
  - 改为直接按边两端 group 聚合
- 最终 score:
  - 在 Go 里合并，不再让 Neo4j 为每个 group 做重复子查询

## 5. 现状结论

- 上一阶段已解决:
  - 函数榜单重复统计
  - snapshot 跨重启复用
- 本阶段主要剩余慢点:
  - package / library / file 三类分组洞察
