# 02 现状分析

- Task ID: 202606041107-update-running-stack
- 日期: 2026-06-04

当前运行的正式服务来自 compose project `deployments`，配置文件为 `deployments/docker-compose.yml`。`codescalpel-frontend` 使用镜像 `code-scalpel:latest`，映射 `0.0.0.0:3000->3000/tcp`；`codescalpel-server` 使用镜像 `code-scalpel-server:latest`，映射 `0.0.0.0:8080->8080/tcp`，健康状态为 healthy。3001 是 Grafana，3003 是 D2 renderer，不是前端；临时 3002 dev server 已停止。

`server` service 的 build 定义为 `context: ..`、`dockerfile: deployments/docker/Dockerfile.server`。`frontend` service 的 build 定义为 `context: ../web/app`、`dockerfile: Dockerfile`。本次最新代码已经提交并推送到 `main`，当前本地分支与 `origin/main` 同步，最新提交为 `ab1c41dc fix(cody): 补齐 Composer 与会话动作`。

影响范围是现有 `server` 与 `frontend` 两个应用容器的镜像与容器实例。由于本次代码改动只涉及 advisor 后端展示投影和 Cody 前端 UI，不需要重建 Postgres、MinIO、Neo4j、Redis、worker、renderer 或 observability 服务。
