# 现状分析

## 当前部署入口

- 主 compose 文件：`deployments/docker-compose.yml`。
- 前端缓存部署脚本：`scripts/deploy-frontend-cached.sh`，只适合单独重建 frontend。
- 本任务需要覆盖重构后的后端与前端运行代码，因此不能只跑前端缓存脚本。

## 当前运行栈

执行 `docker compose -f deployments/docker-compose.yml ps` 显示主栈已在运行：

- `codescalpel-server`：`code-scalpel-server:latest`，端口 `8080`，状态 healthy。
- `codescalpel-frontend`：`code-scalpel:latest`，端口 `3000`，状态 Up。
- PostgreSQL、Neo4j、MinIO、Redis 均为 healthy。
- worker、renderer、hocuspocus、prometheus、grafana 等服务处于 Up。

## 已知问题

- 仓库已有依赖安全告警，本任务不处理。
- 主 compose 使用 `deployments/.data` 作为开发期数据卷，重部署必须保留该目录。

## 上下游

- frontend 通过 `NEXT_PUBLIC_API_URL` 访问 server。
- server 依赖 PostgreSQL、Neo4j、MinIO、Redis、decompiler。
- 文档与绘图工作台页面依赖后端 API 和 renderer 服务。
