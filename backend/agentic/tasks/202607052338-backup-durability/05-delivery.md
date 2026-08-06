# 05 交付总结与闭环

- **task-id**：202607052338-backup-durability
- **状态**：已闭环（P0-6 备份数据保护：覆盖不可替代输入 + 保留 + 可恢复性验证 + opt-in 调度）

## 变更说明

1. **`ops/backup-minio.sh`**（新）：备份 MinIO codescalpel 桶源码归档——minio 容器内 `mc mirror` 只读拉取 → docker cp 出宿主 → 宿主 tar.gz + manifest（对象数对账，不一致即失败）；保留策略。
2. **`ops/backup.sh`**：加 `BACKUP_KEEP=7` 滚动保留（只匹配 pg-*.sql.gz）。
3. **`ops/backup-all.sh`**（新）：统一 PG + MinIO + manifest。
4. **`ops/verify-restore.sh`**（新）：一次性 `pgvector/pgvector:pg16 --rm` 随机高端口容器灌 PG dump → 对账 projects/jobs/users/schema_migrations 行数与主栈；MinIO 备份对象数对账。用完即焚。
5. **`deployments/systemd/cs-backup.{service,timer}`**（新）：daily 03:00 opt-in（提供不安装）。
6. **`ops/common.sh`**：补 MinIO 共享变量；**`ops/README.md`**：备份/恢复 runbook。

## 达成（关闭真实 durability 缺口）

- **MinIO 源码归档从零备份 → 有备份**：这是真正不可替代的输入（1565 对象），此前一旦 MinIO 卷损坏、图谱永久丢失（PG 在但无源码 reanalyze）；
- PG 从「手动、无保留、无验证」→「保留 + 可恢复性对账验证」；
- Neo4j 派生图谱不备份（3.45M 节点）——PG+MinIO 齐即可 reanalyze 重建，是刻意的正确取舍。

## 范围与诚实边界

- **已做**：PG+MinIO 备份 + 保留 + 真实 restore 对账 + opt-in timer + runbook；
- **未做（分期）**：Neo4j 离线 binary dump 作快恢复（需停机）、PITR/WAL 归档（生产）、异地/对象存储备份（规模化）。

## 风险与回滚

- 脚本只读源桶 + 临时容器护栏 + glob 保留，无误删/误连主栈风险；
- 回滚：删新脚本/unit，backup.sh 保留改动可 revert；无数据/应用变更。

## 遗留交接

- 生产：Neo4j 离线 dump（维护窗口）、PITR、异地备份；
- timer 默认不安装，用户按 README opt-in（尊重单机资源，见 ci-runner 搁置同理）。
