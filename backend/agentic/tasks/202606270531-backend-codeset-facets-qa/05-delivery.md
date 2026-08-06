# 交付总结

## 实施内容

- 修复 `graph/qa` JSON unified 路径英文答案吞空格：`delta.content` 聚合改为保留原始字符串，只对 conversation/error 等非 delta 字段继续使用 trim helper。
- 为 file graph 节点新增 `stable_id`，保留原 `id` 为 Neo4j element id，边仍使用 element id 空间，避免破坏现有图谱渲染。
- 改善 `file-declarations` Neo4j 查询：同时匹配 `File.file` 和声明节点 `e.file` 的精确路径与后缀路径，返回声明 stable id。
- 扩展 `GET /api/v1/projects` 响应：新增 `analysis_status`、`analyzed_at`、`stats`、`file_count`、`languages`、`frameworks`、`has_tests`、`test_file_count`、`host`、`architecture`。
- 扩展项目列表过滤/排序：`language`、`visibility`、`source_type`、`status`、`framework`、`host`、`min_entities`、`max_entities`、`has_tests`、`sort=name|recent_analyzed|entities_desc|loc_desc|recent_updated(default)`。
- server AutoMigrate 增加既有 `ProjectFileFingerprint` 模型，保证新部署能创建 fingerprints 表。
- 增加后端测试覆盖 DTO shape、列表 enrichment/过滤/排序、QA 英文拼接、file graph stable id 桥和 file-declarations stable id 返回。

## 兼容性

- 旧字段保持不变；新增字段为向后兼容扩展。
- 旧数据没有 jobs/fingerprints/snapshots 时，项目列表降级为 `analysis_status=none`、空语言/框架、零值 stats，不阻断基础列表。
- `stable_id` 是新增字段，原 file graph `id` 不变。

## 剩余风险

- `stats.entities_total` 优先读 insight snapshot 的 `summary.entities_total`；旧 snapshot 没有该字段时用已知 summary 字段和 `file_count` 做可用近似，不能等价替代 Neo4j catalog summary 的全量类型计数。
- 列表富筛选当前为读时批量聚合后在服务端内存中过滤/排序，适合现阶段闭环；项目数量很大时应后续落 `project_graph_stats` 或物化列表索引。
- B3 catalog search 收紧未在本切片实现，按请求优先级保留为后续低优先事项。

## 闭环结论

本切片已闭环：B1/B2 核心缺口已修复并有回归测试；Part A 的 R-STATUS、R-SIZE、R-LANG、R-TESTS、R-HOST 和低风险 R-LIB/frameworks 已落到项目列表 API，并通过相关 Go tests。
