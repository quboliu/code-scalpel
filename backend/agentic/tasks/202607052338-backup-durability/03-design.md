# 03 方案设计

- **task-id**：202607052338-backup-durability
- **分工**：备份对象与恢复地板策略由 Claude 定（本文档）；脚本/timer/README 重活派 codex；**真实 restore 对账验证** Claude 亲做。

## 变更点（codex 实施）

1. **`ops/backup-minio.sh`**（新）：`docker exec codescalpel-minio mc alias set ...` + `mc mirror --overwrite loc/codescalpel <OPS_DIR/backups/minio-<ts>/>`（只读拉取，不改源桶）；打 tar.gz + 记对象数到 manifest。凭证走 common.sh 变量（不 echo）。
2. **`ops/backup.sh`**：末尾加保留——保留最近 `BACKUP_KEEP`（默认 7）份 `pg-*.sql.gz`，删更旧（只匹配该 glob，绝不误删）。
3. **`ops/backup-all.sh`**（新）：调 backup.sh + backup-minio.sh，写统一 manifest（时间戳/PG 文件/MinIO 对象数/图节点数快照供参考），应用保留到两类。
4. **`ops/verify-restore.sh`**（新）：起一次性 `postgres:16` 容器（`--rm`，随机高端口，`CS_TEST_STACK` 精神的护栏——绝不连主栈），gunzip PG dump 灌入 → 对账关键表行数（projects/jobs/users/schema_migrations）与主栈一致；MinIO 备份：解 tar 对象数 == 源桶数。**只读验证，用完即焚**。
5. **`deployments/systemd/cs-backup.service` + `.timer`**（新）：OnCalendar=daily（03:00），ExecStart 调 backup-all.sh；`.service` 为 oneshot；README 说明 opt-in 安装（`systemctl --user enable` 或 root 装），**不自动安装**。
6. **`ops/README.md`**：备份/恢复 runbook——backup-all 用法、保留、verify-restore、灾难恢复全链（PG restore → MinIO restore → reanalyze 重建 Neo4j）、timer 安装。

## 候选对比

| 决策 | 选定 | 理由 |
| --- | --- | --- |
| 备份 Neo4j 图谱 vs 备份 MinIO 源码 | MinIO 源码（+ PG） | 图谱派生可 reanalyze 重建；源码不可替代且当前零备份 |
| Neo4j 离线 dump | 分期 | 需停机；PG+MinIO 已是恢复地板 |
| 强制装 timer | 否，opt-in | 尊重单机资源，用户决定 |
| PITR/WAL | 分期（生产） | 单机 dev 复杂度不值 |

## 风险/回滚

- 脚本误删/误连主栈：verify-restore 只打 `--rm` 临时容器 + 护栏；保留策略只匹配自身命名 glob；MinIO mirror 只读；
- 回滚：删新脚本/unit，backup.sh 保留改动可 revert；无数据变更。

## 验证方案

1. `bash -n` 语法检查所有脚本；`backup-all.sh` 实跑产出 PG+MinIO 备份 + manifest；
2. **verify-restore 真实对账**：PG dump restore 临时容器 → projects/jobs/users/schema_migrations 行数 == 主栈；MinIO 备份对象数 == 1565；
3. 保留：造 8 份假 PG 备份跑保留 → 剩 7 份最新；
4. systemd unit 语法合法。
