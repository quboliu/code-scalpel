# 02 现状分析

- **task-id**：202607052338-backup-durability

- `ops/backup.sh`：仅 `pg_dump --no-owner --clean --if-exists | gzip` → `ops/backups/pg-<ts>.sql.gz`；`require_stack` 护栏；无保留、无 Neo4j/MinIO、无 restore 验证。
- `ops/restore.sh`：PG restore（--clean 覆盖），交互确认；恢复后建议 reanalyze。
- `ops/common.sh`：`PG_CONTAINER=codescalpel-postgres` `PG_USER/PG_DB=postgres/codescalpel` `NEO4J_CONTAINER=codescalpel-neo4j` `MINIO`（桶 codescalpel）；helper `pg_query/neo4j_query`；`OPS_DIR/REPO_ROOT`。
- MinIO：容器内 `mc` 可用；桶 `codescalpel` 现 **1565 对象**（source.zip 等）；零备份。
- Neo4j：APOC 已装（可在线逻辑导出，但 3.45M 节点重导入慢）；`neo4j-admin database dump` 需停机（不能 dump 运行中挂载的库）。
- 无 `deployments/systemd/`。

## 关键事实

- 恢复地板 = PG（元数据）+ MinIO（源码）→ reanalyze 重建 Neo4j；缺 MinIO 备份是最大缺口。
- 保留/验证/调度全缺。
