# ops/ —— Code Scalpel 运维脚本工具箱

本目录收纳 Code Scalpel **本地/单机部署的日常运维脚本**。它们把过去反复手敲的
docker / psql / cypher / curl 操作沉淀成一组一致、可组合的命令，覆盖「看状态 →
查任务 → 看图谱 → 重分析 → 看日志 → 连库 → 重建服务 → 回收磁盘 → 备份恢复 →
一键重置」整条日常运维链路。

> **路线规划**：这批脚本是**未来专门 CLI 工具的前身**。每个脚本对应未来 CLI 的一个
> 子命令（如 `csctl status` / `csctl jobs --watch` / `csctl reanalyze all`），
> `common.sh` 对应 CLI 的「配置 + 底层 client」层。先以脚本形态把功能与边界打磨稳定，
> 再统一收敛成单一 CLI（Go/Bash 待定）。新增运维能力请先加到这里。

## 约定

- 所有脚本 `source ./common.sh` 取共享配置（仓库路径、容器名、DB 凭证、API 地址、
  样例语言列表）与工具函数（`pg` / `cypher` / `api_token` 等）。**改配置只改 common.sh**。
- 凭证只在 `common.sh` 用变量替换，**不 echo、不落盘**（遵守仓库凭证纪律）。
- 默认连本机栈（postgres/neo4j/server 容器 + localhost API）。多数脚本会先
  `require_stack` 确认核心容器在跑。
- 直接运行：`bash ops/<script>.sh ...` 或 `./ops/<script>.sh ...`（均已 `chmod +x`）。

## 脚本一览

| 脚本 | 作用 | 常用法 |
| --- | --- | --- |
| `common.sh` | 共享配置 + 工具函数（被其它脚本 source，不单独跑） | — |
| `status.sh` | **健康总览**：容器状态 / 项目数 / 节点数 / job 队列 / 数据目录磁盘 | `ops/status.sh` |
| `jobs.sh` | 分析任务队列 | `ops/jobs.sh` · `--failed` · `--watch` |
| `graph-stats.sh` | 知识图谱规模与边类型分布 | `ops/graph-stats.sh` · `... rust` · `... <project-id>` |
| `reanalyze.sh` | 触发重新分析（force re-queue，走完整 worker 流程重建图谱） | `ops/reanalyze.sh all` · `... java` |
| `logs.sh` | 服务日志（带 grep 过滤 / 跟随） | `ops/logs.sh --list` · `... server 'seed'` · `... worker-c -f` |
| `db-shell.sh` | 快速进 psql / cypher-shell（免记凭证） | `ops/db-shell.sh pg` · `... neo4j "<cypher>"` |
| `rebuild.sh` | 重建并热替换单个服务镜像（含 worker-joern 的 buildx 特殊处理） | `ops/rebuild.sh server` · `... worker-joern` |
| `docker-gc.sh` | Docker 磁盘巡检与**安全**回收（绝不 prune --volumes） | `ops/docker-gc.sh` · `--prune` |
| `backup.sh` | 备份 Postgres 元数据（pg_dump 在线一致快照） | `ops/backup.sh` |
| `backup-minio.sh` | 备份 MinIO `codescalpel` 桶源码归档（只读 mirror + tar.gz） | `ops/backup-minio.sh` |
| `backup-all.sh` | 统一备份恢复地板：PG 元数据 + MinIO 源码归档 + manifest | `ops/backup-all.sh` |
| `verify-restore.sh` | 用一次性 `postgres:16 --rm` 容器验证 PG dump，并只读对账 MinIO 对象数 | `ops/verify-restore.sh <pg> <minio>` |
| `restore.sh` | 从 backup 快照恢复 Postgres | `ops/restore.sh <file> [--yes]` |
| `reset-redeploy.sh` | **一键完全重置 + 从零重部署**（删容器/自建镜像 + wipe DB + 从 example/ 重 seed 重分析） | `ops/reset-redeploy.sh [--yes]` |

## 备份与恢复

恢复地板只包含两个不可替代输入：Postgres 元数据与 MinIO 源码归档。Neo4j 图谱不做日常备份，
恢复后通过 `ops/reanalyze.sh all` 从 PG + MinIO 重建。

### 手动备份

```bash
# 一次性备份 PG + MinIO，并写 manifest
ops/backup-all.sh

# 调整滚动保留份数，默认 BACKUP_KEEP=7
BACKUP_KEEP=14 ops/backup-all.sh

# 单独备份 PG 或 MinIO
ops/backup.sh
ops/backup-minio.sh
```

产物默认写入 `${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/backups/`：

- `pg-<时间戳>.sql.gz`：Postgres `pg_dump`；
- `minio-<时间戳>.tar.gz`：MinIO `codescalpel` 桶源码归档；
- `backup-<时间戳>.manifest` 与 `minio-<时间戳>.manifest`：对象数、校验和与参考快照。

保留策略只删除自身命名的备份文件：`pg-*.sql.gz` 与 `minio-*.tar.gz`。不会通配删除
manifest 或其它文件。

### 恢复验证

```bash
# 默认验证最新一组备份
ops/verify-restore.sh

# 显式指定备份
ops/verify-restore.sh ${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/backups/pg-YYYYmmdd-HHMMSS.sql.gz ${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/backups/minio-YYYYmmdd-HHMMSS.tar.gz
```

`verify-restore.sh` 会起一次性 `postgres:16` 容器，使用 `--rm`、随机高端口与独立容器名。
脚本只从主栈读取关键表行数用于对账，不会恢复或覆盖 `codescalpel-postgres`。MinIO 验证只读
源桶对象数，并与 tar 包内对象数对账。

### 灾难恢复 runbook

1. 启动干净的 Code Scalpel 栈，确认 `codescalpel-postgres` 与 `codescalpel-minio` 正常运行。
2. 恢复 PG 元数据：

   ```bash
   ops/restore.sh ${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/backups/pg-YYYYmmdd-HHMMSS.sql.gz --yes
   ```

3. 恢复 MinIO 源码归档到新的空桶或灾后桶：

   ```bash
   source ops/common.sh
   mkdir -p "$CS_TMP_DIR"
   restore_dir="$(mktemp -d -p "$CS_TMP_DIR" minio-restore.XXXXXX)"
   tar -xzf "$BACKUP_DIR/minio-YYYYmmdd-HHMMSS.tar.gz" -C "$restore_dir"
   docker cp "$restore_dir/$MINIO_BUCKET" "$MINIO_CONTAINER:/tmp/cs-minio-restore-$MINIO_BUCKET"
   docker exec "$MINIO_CONTAINER" mc alias set "$MINIO_ALIAS" "$MINIO_ENDPOINT" "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY" >/dev/null
   docker exec "$MINIO_CONTAINER" mc mirror --overwrite "/tmp/cs-minio-restore-$MINIO_BUCKET" "$MINIO_ALIAS/$MINIO_BUCKET"
   ```

4. 重建 Neo4j 派生图谱：

   ```bash
   ops/reanalyze.sh all
   ops/jobs.sh --watch
   ```

5. 跑恢复验证或业务冒烟，确认 PG 关键表、MinIO 对象数与分析任务状态符合预期。

### 定时备份（opt-in）

仓库只提供 systemd unit，不自动安装。不要修改 unit 写死 checkout 路径；
复制 `cs-backup.env.example` 为 systemd `%E/code-scalpel/backup.env`，再在本地 env 文件中设置
`CS_REPO_ROOT`。用户级 `%E` 为 `~/.config`，系统级 `%E` 为 `/etc`。

用户级安装：

```bash
mkdir -p ~/.config/systemd/user
cp deployments/systemd/cs-backup.service deployments/systemd/cs-backup.timer ~/.config/systemd/user/
mkdir -p ~/.config/code-scalpel
cp deployments/systemd/cs-backup.env.example ~/.config/code-scalpel/backup.env
# 编辑 ~/.config/code-scalpel/backup.env，填写 CS_REPO_ROOT
systemctl --user daemon-reload
systemctl --user enable --now cs-backup.timer
systemctl --user list-timers cs-backup.timer
```

系统级安装：

```bash
sudo cp deployments/systemd/cs-backup.service deployments/systemd/cs-backup.timer /etc/systemd/system/
sudo install -d -m 0755 /etc/code-scalpel
sudo install -m 0600 deployments/systemd/cs-backup.env.example /etc/code-scalpel/backup.env
# 编辑 /etc/code-scalpel/backup.env，填写 CS_REPO_ROOT
sudo systemctl daemon-reload
sudo systemctl enable --now cs-backup.timer
sudo systemctl list-timers cs-backup.timer
```

## 典型场景

```bash
# 开机看一眼全栈
ops/status.sh

# 改了分析器/写入层后，重建 worker 并给所有样例补图谱
ops/rebuild.sh worker-joern
ops/reanalyze.sh all
ops/jobs.sh --watch                 # 盯到全部 success

# 看某语言图谱边类型对不对
ops/graph-stats.sh rust

# 排查某服务
ops/logs.sh server 'error'
ops/db-shell.sh pg "select language,status from jobs;"

# 磁盘紧张时安全回收
ops/docker-gc.sh --prune

# 备份恢复地板
ops/backup-all.sh

# 彻底推倒重来（从 example/ 从零部署）
ops/reset-redeploy.sh
```

## 设计边界（重要）

- **wipe / reset 类**（`reset-redeploy.sh`、`restore.sh`）默认交互确认，`--yes` 跳过；
  破坏性操作只清该清的（reset 清 postgres/neo4j/minio，保留 grafana/prometheus/
  redis/server-memories）。
- **docker-gc 永不** `prune --volumes`、永不删带 tag 的镜像——只回收 dangling 镜像 /
  停止容器 / 悬空 build cache。
- **worker-joern 构建**必须 buildx `--build-context joern_cache=...`（Dockerfile 用
  `--mount=from=joern_cache`），`rebuild.sh` / `reset-redeploy.sh` 已封装，无本地缓存时
  用空目录占位触发在线下载。
- 样例 seed **完全本地化**：源自 BUILD 的只读测试语料 `fixtures/seed-assets/`，不依赖 GitHub、
  不进 Git；每次 reset 都从该受控目录重 seed + 重分析。
- 主栈持久化数据默认落在 `${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/runtime/main/`。
  `CS_BUILD_ROOT` 可通过 shell 环境自定义，`CS_PROJECT_BUILD_ROOT` 必须在该根内；区分栈时在项目根内设置
  `CS_DATA_DIR` 或对应栈变量，`scripts/compose.sh` 会规范化并拒绝越界。
- 容器文件型凭证默认只读挂载
  `${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/secrets/.api_key`；Aranya 内不得保留
  `backend/.api_key`，也不得通过 `CS_API_KEY_FILE` 指回源码工作区。
