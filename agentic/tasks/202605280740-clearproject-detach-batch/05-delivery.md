# 05 交付总结 — ClearProject 删边批量化

## 文档信息

- Task ID: 202605280740-clearproject-detach-batch
- 日期: 2026-05-28
- 负责人: Claude

## 1. 变更说明

- `pkg/graph/neo4j/writer.go`：新增 `deleteProjectEdgesBatch`（批量删项目所有 incident
  关系，bulkMutationBatchSize=10000）；`ClearProject` 改为先批量删边、再批量删节点，
  避免高出度节点 DETACH DELETE 单事务删海量关系 OOM。
- 新增集成测试 `writer_clearproject_test.go::TestClearProjectHighDegreeE2E`。
- **未加** (project_id, id) 唯一约束（codex 建议）：实测确认 (project_id, id) 是
  bitemporal 时序版本键、本就非唯一，加约束会破坏模型；fan-out 已被建边 MATCH 的
  `NOT :Deleted` 过滤防住。详见 03。

## 2. 验收结果

| 验收项 | 结果 |
| --- | --- |
| go build/vet | 通过 |
| TestClearProjectHighDegreeE2E（live Neo4j） | **PASS 50s**：hub 出度 2 万 → ClearProject → nodes=0/edges=0、无 OOM |
| 真实 DB 未受影响 | 862 项目不变，测试项目 defer 清理无残留 |

## 3. 说明

`ClearProject` 由 `WriteIR`（全量路径）调用，生产实际走 `WriteIRIncremental`（增量，
#108 已加固），故本次为**防御性加固**（codex 标 P2，隐患真实但非生产热路径）。

## 4. 后续 follow-up

- Entity 唯一约束：经评估为不适用（bitemporal），关闭该建议。
- Joern AST 边粒度（边量大）：用户决定保持现状，见记忆 `joern-edge-granularity-tradeoff`。

## 5. 闭环结论

本任务已闭环。ClearProject 高出度 DETACH DELETE OOM 隐患已加固并真实验证（出度 2 万
hub 清空无 OOM）。
