# 04 验证记录 — Neo4j writer OOM 批量化

## 文档信息

- Task ID: 202605280630-neo4j-writer-oom-batch
- 日期: 2026-05-28
- 负责人: Claude（实现/验证）+ Codex（只读审查）

## 1. 单元/编译

- `go build ./...` 通过；`go vet ./pkg/graph/neo4j/` 通过；`go test ./pkg/graph/neo4j/` 通过。

## 2. Codex 只读审查结论

- 确认 `deleteEdgesBatch` + LIMIT-loop 语义正确、收敛、不死循环；`CALL{}IN
  TRANSACTIONS` 因需 implicit transaction 不适配现有 managed transaction 架构，
  当前 loop 更贴合 `deleteProjectBatch`。
- 额外揪出 3 处同类全项目单事务写隐患（`detectDeletions` / `cleanupUpsertMarkers`
  / `deleteProjectBatch` DETACH DELETE 高出度 / 缺唯一约束）。前两个 P1 本次一并
  批量化；DETACH DELETE 高出度与唯一约束（P2）留 follow-up。

## 3. 部署级真实验证（症状级，复现原失败场景）

主仓库 buildx 重建 worker-joern 镜像（含修复后 writer.go）+ recreate joern worker，
真实 `POST /analyze {"language":"c","force":true}` re-queue **redis**（原 OOM 现场，
179K 行 C，CPG 产出 1147130 节点 / 2152600 边 / 18 类）。

### 3.1 修复前（基线，已记录）

旧 writer 单事务删全项目边，redis 在 `phase 2 recreate edges → delete old edges`
报 `MemoryPoolOutOfMemoryError`（超 3.4 GiB 事务内存）→ job failed（3 次重试耗尽）。

### 3.2 修复后（本次实测）

- worker 日志：`phase 2 — recreate edges edge_count=2152600` 正常进入，批量删边过程
  Neo4j 边数平滑递减（1.13M → 549K → 385K → 194K → ...）后回升，**全程无
  MemoryPoolOutOfMemoryError / TransactionExecutionLimit / failed to delete**。
- **redis job 最终 status = success**（attempt=1，无重试）。
- 生产 Neo4j redis 边类型从修复前旧图 **12 类** → **17 类**（READS=414952、
  WRITES=237868、DECLARES=22346、INSTANTIATES=341、CFG_NEXT=209388 等新边落库；
  SENDS_TO=1 与部分 METHOD→PARAMETER READS/WRITES 被既有 vocab 校验按 schema 丢弃，
  属正常）。

### 3.3 其它样例不回归

同轮 re-queue 的 fastapi（python，475820 节点）+ 早前 tokio/leveldb 均 success，
批量化的 detectDeletions/cleanupUpsertMarkers/删边在它们上也跑通无 OOM。

## 4. 性能调优验证

`bulkMutationBatchSize` 1000→10000 已 commit + 重建镜像 + recreate worker 生效，
用于后续大项目重分析（redis 删边事务 ~2150→~215，减 90% 往返）。本轮 redis 验证
跑在 batch=1000 镜像上即已成功（修复正确性不依赖 batch 大小，10000 仅提速）。

## 5. 结论

writer OOM 修复在**原始失败场景 redis 上端到端验证通过**：不再 OOM，job success，
17 类边落生产 Neo4j，其它样例不回归。
