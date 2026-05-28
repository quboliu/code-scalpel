# 01 需求分析 — ClearProject DETACH DELETE 高出度加固

## 文档信息

- Task ID: 202605280740-clearproject-detach-batch
- 日期: 2026-05-28
- 负责人: Claude（实现/验证）
- 来源: codex 审查 #108 时标记的 P2 隐患

## 1. 背景

codex 审查 Neo4j writer OOM 修复时指出：`ClearProject` 走 `deleteProjectBatch`，
每批 `DETACH DELETE` 1000 个节点。`DETACH DELETE` 会在同一事务里删除该节点的**所有
incident 关系**。Joern 系大项目（如 redis）存在高出度节点（File/Method CONTAINS
或被 CALLS 上万），一批 1000 个高出度节点可能在单事务删除数百万条关系 → 撞 Neo4j
`dbms.memory.transaction.total.max`(3.4 GiB) → OOM。

## 2. 目标

ClearProject 清空任意项目（含高出度节点）时单事务内存有界，不 OOM。

## 3. 非目标

- 不加 `(project_id, id)` 唯一约束（codex 另一建议）—— 见 03 设计的排除理由
  （bitemporal 模型 (project_id,id) 本就非唯一）。
- 不改增量写路径（#108 已加固，且生产实际走增量）。

## 4. 影响范围

`pkg/graph/neo4j/writer.go` 的 `ClearProject`。注：`ClearProject` 由 `WriteIR`
（全量清+重写）调用，生产已改走 `WriteIRIncremental`（增量），故 `WriteIR`/
`ClearProject` 当前仅 e2e 测试/legacy 路径在用 —— 本任务为**防御性加固**，影响面低
但 codex 标记的隐患真实存在。

## 5. 验收

构造高出度节点（hub 出度 2 万）真实图谱 → ClearProject → 断言清空且无 OOM。
