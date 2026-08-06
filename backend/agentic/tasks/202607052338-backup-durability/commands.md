# commands.md

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 探 neo4j-admin/APOC/图规模、MinIO mc/桶对象数 | 定备份对象 | 图 3.45M 派生可重建；MinIO 1565 对象不可替代零备份 |
| 2 | codex 写 6 项脚本/unit/README | 体力活 | bash -n 过 |
| 3 | 组长 review 三安全红线 | 护栏/只读/glob | 通过 |
| 4 | `bash ops/backup-all.sh` 真跑 | 症状级 | tar not found（minio 无 tar）→ 组长修：宿主 tar via docker cp |
| 5 | `bash ops/verify-restore.sh` 真跑 | 可恢复对账 | vector 扩展缺失（vanilla postgres）→ 组长修：pgvector 镜像 |
| 6 | 重跑 backup-all + verify-restore | 决定性验证 | PG 4 表行数=主栈、MinIO 1565=1565、通过 |
| 7 | 造 9 假备份测保留 | 保留策略 | 剩 7 |
| 8 | 清理 2.8G 产物 + 确认 gitignore | 省磁盘 | 产物不入库 |
| 9 | commit/merge | 合入 | 见 05 |
