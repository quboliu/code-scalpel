# 01 需求分析 — Neo4j writer 全项目单事务写 OOM 批量化

## 文档信息

- Task ID: 202605280630-neo4j-writer-oom-batch
- 日期: 2026-05-28
- 负责人: Claude（实现）+ Codex（审查）
- 触发: v1.4 #2 cpg-to-ir.sc 扩边后 redis 重分析失败

## 1. 背景

#2 让 Joern 输出边数大增。redis（C，最大样例）重分析时 worker 报：

```
failed to write to Neo4j: phase 2 recreate edges: failed to delete old edges:
TransactionExecutionLimit: timeout (exceeded max retry time: 30s) ...
Neo.TransientError.General.MemoryPoolOutOfMemoryError
(allocation of extra 48 MiB would use more than limit 3.4 GiB ...
dbms.memory.transaction.total.max threshold reached)
```

redis 边数 2,152,601。`recreateEdges` 的「delete old edges」是**单事务**删全项目
边，215 万条关系一次性进事务内存 → 超 Neo4j 3.4 GiB 事务内存上限 → 失败回滚
（redis 停在旧图谱，数据未损）。其余样例（tokio/leveldb/fastapi）边少所以成功。

## 2. 目标

- redis 等大项目重分析能成功落库（达到 #2 的 17 类边）。
- 修掉 writer 里所有「全项目单事务写」反模式，杜绝大项目 OOM。

## 3. 非目标

- 不改 Neo4j 事务内存上限（band-aid，治标不治本）。
- 不改 #2 的 cpg-to-ir.sc 扩边逻辑（边多是预期，写入侧要扛得住）。

## 4. 影响范围

`pkg/graph/neo4j/writer.go`。该文件被 worker（cmd/worker）和 server 共用，改动
后需重建 worker-joern 镜像并 recreate joern worker 才生效。

## 5. 风险

- 批量循环写法要保证收敛（不死循环）：每批操作后匹配集必须缩小。
- 性能：分批增加事务往返次数（redis ~2150 批），需确认可接受。

## 6. 验收

- 真实 re-queue redis（force）分析成功，Neo4j 落 17 类边（含 READS/WRITES 等）。
- 其余样例不回归。
