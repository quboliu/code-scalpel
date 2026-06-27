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
| `restore.sh` | 从 backup 快照恢复 Postgres | `ops/restore.sh <file> [--yes]` |
| `reset-redeploy.sh` | **一键完全重置 + 从零重部署**（删容器/自建镜像 + wipe DB + 从 example/ 重 seed 重分析） | `ops/reset-redeploy.sh [--yes]` |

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
- 样例 seed **完全本地化**：源自仓库根 `example/`（7 个 zip），不依赖 github、不走
  go:embed；每次 reset 都从 example/ 自动重 seed + 重分析。
- 主栈持久化数据默认落在后端/前端仓库外的 `../data/code-scalpel/`；需要换盘或换目录时，
  统一设置 `CS_DATA_DIR=/absolute/path` 后再运行 compose 或 ops 脚本。
