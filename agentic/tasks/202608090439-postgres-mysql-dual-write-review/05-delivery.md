# PostgreSQL／MySQL 双写事务边界审计交付

## 任务目标

核实项目所称“双写”是否指 PostgreSQL 与 MySQL，并判断正式实现是否采用两阶段提交（2PC／XA）。本任务仅做代码与运行栈审计，不修改生产代码、配置或数据。

## 结论

正式运行实现中不存在 PostgreSQL ↔ MySQL 双写，也不存在 2PC／XA。后端唯一关系型数据库连接器是 PostgreSQL；另一个跨存储写入目标是 Neo4j。当前运行栈同样只有 `codescalpel-postgres` 与 `codescalpel-neo4j`，没有 Code Scalpel 的 MySQL 容器。

PostgreSQL ↔ Neo4j 路径采用顺序写入与失败重试：PostgreSQL transaction 内先把 `analysis_runs` 内存／事务状态推进为 `in_progress`，同步调用 Neo4j 分阶段写图；写图成功后才在同一 PostgreSQL transaction 保存 fingerprints、`completed` 状态与 latest-successful CAS。ADR 明确规定“绝不开跨库 transaction”。

这条路径提供的是最终一致性，不是原子提交：

- Neo4j 写入失败时，PostgreSQL fingerprints 不提交，失败状态随后独立落盘；下一轮以新 run 重试。
- Neo4j 成功、随后 PostgreSQL commit 或 fingerprints 保存失败时，Neo4j 已产生变更，PostgreSQL 会回滚并把 run 标为失败；下一轮依靠可重放写入重新收敛。
- Neo4j 写图又分为节点 upsert、边重建、删除检测三阶段，批次各自 `ExecuteWrite`；中途失败可以留下部分图状态。
- 当前该路径没有专用 transactional outbox、跨库 coordinator 或自动 reconciliation worker；主要护栏是 project advisory lock、图写状态、fingerprint 顺序与重试。

若未来真的引入 PostgreSQL → MySQL 迁移双写，推荐保持 PostgreSQL 为单一真源，采用 PostgreSQL transaction 内写业务数据＋outbox，再由幂等 relay 异步写 MySQL，并配套 checkpoint、重试／死信、checksum 对账、shadow read 与灰度 cutover；不建议默认引入 2PC。只有业务不变量明确要求两个不可合并的写主同时原子可见，并愿意承担 coordinator、长事务锁与 in-doubt transaction 运维成本时，才应单独评估 2PC。

## 关键证据

- `backend/internal/database/postgres.go`：正式 GORM connector 只使用 `gorm.io/driver/postgres`。
- `backend/go.mod`：包含 PostgreSQL、Neo4j 与 MinIO client，不含 MySQL driver。
- `backend/pkg/worker/incremental_executor.go:114-170`：PostgreSQL transaction 包住决策、同步 Neo4j 调用与后续 fingerprints／run 保存。
- `backend/pkg/graph/neo4j/writer.go:128-173`：Neo4j 写图分为三个阶段。
- `backend/pkg/graph/neo4j/writer.go:1078-1116`：每个写批次独立 `ExecuteWrite`。
- `backend/docs/adr/0005-incremental-analysis.md:870-874`：明确禁止 PostgreSQL ↔ Neo4j 跨库 transaction。
- 运行产物：`docker ps` 显示 `codescalpel-postgres`、`codescalpel-neo4j`，未显示 Code Scalpel MySQL 容器。

## 验证与边界

已完成源码调用链、依赖清单、ADR 与当前容器清单交叉核对。未触发数据库写入、任务执行或故障注入；因此本结论证明当前架构和代码没有 2PC，不声称已通过运行故障注入穷尽所有一致性窗口。

