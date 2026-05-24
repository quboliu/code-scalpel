# 05 交付总结与闭环

## 文档信息

- Task ID: 202605140254-knowledge-graph-schema-review
- 需求标题: 知识图谱 Schema 设计评审
- 日期: 2026-05-14
- 负责人: utm
- 任务分级: 豁免(纯代码阅读与分析,不产生代码改动)

---

## 任务目标

梳理本仓库知识图谱的整体 schema 设计,形成现状说明,并基于代码核实指出设计缺陷与不足。

## 结论

- 评审已完成,完整内容见 `docs/insights/knowledge-graph-schema-review.md`。
- schema 整体分层合理(IR → Neo4j 属性图),但存在 12 项缺陷,其中 2 项为 P0 级数据正确性问题。
- 本任务为纯分析,未产生任何代码改动,无需回滚预案。

## 关键发现

1. **P0 — 无唯一性约束**:`(Entity.id, project_id)` 唯一性纯靠应用层 `MERGE`,数据库不兜底;全量路径 `WriteNodes` 用 `CREATE`,并发或清理不彻底时会产生重复节点。
2. **P0 — 嵌入向量陈旧**:增量写入时 modified 节点保留旧 embedding,`GetEntityTextsForEmbedding` 只挑 `embedding IS NULL`,导致内容变更的实体永不重新嵌入,RAG 返回过时语义。
3. **P1 — 边时态模型缺失**:`valid_from/valid_to/:Deleted` 只覆盖节点;边靠"全删重建",SnapshotDiff 无法表达边级变更,且存在写放大热点。
4. **P1 — 墓碑无 GC、双写入路径语义不一致**。
5. **P2/P3 — 边无 `project_id`、属性 schema 隐式硬编码、无物理隔离、迁移无回滚** 等。

## 遗留问题与后续建议

- 本报告仅为评审,未立项修复。建议针对 P0 缺陷分别立项走完整 A 级工作流:
  - 立项 1:增加 `(id, project_id)` 唯一性约束并统一全量/增量写入路径。
  - 立项 2:基于 `content_hash` 在增量写入时失效 modified 节点 embedding。
- P1/P2 缺陷可在 P0 处理后再评估。

## 闭环结论

- 本次任务已闭环:评审目标达成,结论与证据完整落盘。
