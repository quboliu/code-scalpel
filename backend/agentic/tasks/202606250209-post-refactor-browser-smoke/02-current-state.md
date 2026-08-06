# 现状分析

## 当前运行状态

- 当前分支为 `main`，与 `origin/main` 对齐。
- `codescalpel-*` 容器已在本机运行约 5 小时，前端暴露 `3000`，后端暴露 `8080`，数据库、Neo4j、MinIO、Redis、Worker、渲染器与监控容器均在运行。
- 最近一次重构提交为 `3b613c17 refactor(doccreation): 拆出图集引用解析文件`，已推送到远端。

## 部署入口

- 官方本地入口为 `deployments/docker-compose.yml`。
- README 记录的标准启动方式为 `docker compose -f deployments/docker-compose.yml up -d`，重建前端可用 `up -d --build frontend`。
- 当前需要全栈级重新部署，因此采用 compose 全栈重建，而不是只重启前端或 server。

## 持久数据

`deployments/docker-compose.yml` 使用 `deployments/.data/*` 作为 Postgres、Neo4j、MinIO、Redis、Prometheus、Grafana 等持久目录。为了避免开发期数据丢失，本轮只重建容器和镜像，不执行带卷删除的命令。

## 验证工具

使用仓库内 `frontend-verify` skill 的 Puppeteer harness，对真实部署的前端做截图、Console error 收集和页面级症状验证。
