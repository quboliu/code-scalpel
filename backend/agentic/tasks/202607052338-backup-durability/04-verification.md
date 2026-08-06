# 04 部署与验证

- **task-id**：202607052338-backup-durability

## 语法与安全 review

- 全脚本 `bash -n` 通过；systemd unit 内容核验（timer daily 03:00 + Persistent + 随机延迟；service oneshot 调 backup-all）。
- **三条安全红线逐条 review 通过**：verify-restore 只起 `--rm` + 随机高端口 + 绑 127.0.0.1 + trap cleanup 的临时容器，绝不写主栈；backup-minio 仅 `mc mirror` 源→本地（`--overwrite` 作用于本地目标），无 rm/mv/put 反写源桶；保留策略 `ls -t <glob> | tail` + `rm -f --` 只匹配自身命名。

## 真实运行验证（组长亲跑，症状级）

1. `backup-all.sh` 实跑：PG dump 28M + MinIO mirror 2.8G（1565 对象）+ manifest 产出。
2. **verify-restore 决定性对账**：PG dump 灌进一次性 `pgvector/pgvector:pg16` 容器 → 关键表行数与主栈**逐表精确一致**：projects 149=149、jobs 868=868、users 16=16、schema_migrations 39=39；MinIO 备份对象 1565=1565。**备份证明可恢复，非仅创建**。
3. 保留策略：造 9 份假备份跑保留 → 剩 7 份最新。
4. `ops/backups` 已 gitignore（2.8G 产物不入库）；验证后大产物已清理释放磁盘。

## 组长 review 中抓修的 2 个真 bug（只有真跑才暴露）

- **Bug 1**：backup-minio 在 minio 容器内 `tar`，但 minio/mc 镜像**无 tar** → 改为容器内只 `mc mirror`，`docker cp` 出到宿主，由**宿主 tar** 打包。
- **Bug 2**：verify-restore 用 vanilla `postgres:16`，但 PG dump 含 `CREATE EXTENSION vector`（pgvector）→ 改用与主栈相同的 `pgvector/pgvector:pg16`。

印证测试铁律：`bash -n` 过不等于能跑，症状级真实运行才抓得到镜像能力缺失这类问题。
