# 需求与验收口径

task-id：`202608130920-container-path-audit`

## 背景

Code Scalpel 的主数据已经迁入 `/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/`，但复核发现
本机 secret 仍可从 Aranya 绑定，部分正式入口可以绕过路径 wrapper，统一静态检查本身也会
误报正确的 BUILD 路径。用户要求整改，彻底收口容器路径边界。

## 用户故事

作为需要定期备份 Aranya 的工作台维护者，我希望任何 Code Scalpel 容器运行状态、secret、
数据库、监控数据、缓存和测试 fixture 都不能落入 Aranya；即使从 Makefile、运维脚本或验证
脚本启动，也必须经过同一套 fail-closed 路径检查。

## 目标

- 将容器 `.api_key` 的唯一宿主机位置改为项目 BUILD 根下的 `secrets/.api_key`。
- 所有正式 Compose 起停与构建入口统一调用 `scripts/compose.sh`。
- 静态拒绝 Docker named volume、非 allowlist 的 Aranya bind、Aranya 可写 bind和 BUILD 外路径。
- 修复 `scripts/check-deployment-paths.sh` 对正确绝对 BUILD 路径的误报。
- 扩充负向测试，覆盖 secret、只读伪装、named volume 与入口绕过回归。
- 在确认无容器引用后，删除此前部署遗留的过时 `code-scalpel-*` 本机镜像。

## 非目标

- 不启动、重建或部署 Code Scalpel 容器。
- 不修改现有 PostgreSQL、Neo4j、MinIO、Redis、Prometheus 或 Grafana 数据。
- 不生成、读取或迁移真实 API key；当前 `backend/.api_key` 不存在。
- 不执行全局 Docker prune，不清理 BuildKit cache、基础镜像或其他项目资源。

## 验收标准

1. 15 组 Compose 拓扑的所有可写 bind 都解析到项目 BUILD 根，Docker volume mount 为零。
2. Aranya bind 仅允许精确列出的版本化源码/config，且全部只读。
3. 四套验证 Compose 的五处 API key bind 默认解析到
   `BUILD/projs/code-scalpel/secrets/.api_key`；BUILD 外覆盖值被拒绝。
4. `backend/Makefile`、运维/测试脚本和 perf 栈不存在可创建容器的直接 `docker compose` 入口。
5. `scripts/check-deployment-paths.sh` 和 `scripts/test-deployment-paths.sh` 均通过。
6. Aranya 内不产生探针目录、secret、运行数据或指向 BUILD 的软链接。
7. Docker 中不存在 Code Scalpel 容器、项目 named volume 或过时 `code-scalpel-*` 镜像 tag。
