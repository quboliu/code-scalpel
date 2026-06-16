# 现状分析

## 观测事实

1. `docker ps` 与 `docker ps -a` 均没有 `codescalpel-server`、`codescalpel-frontend`。
2. `curl http://127.0.0.1:8080/health` 连接失败。
3. `curl http://127.0.0.1:3000/.../graph` 连接失败。
4. Docker daemon 为 `enabled` 且 `active`，说明系统级 Docker 自启链路正常。
5. `deployments` compose project 内其他依赖服务已经随开机恢复，例如 Postgres、Neo4j、MinIO、Redis、workers。
6. `deployments/docker-compose.yml` 中 `server` 与 `frontend` 均配置了 `restart: unless-stopped`。
7. 上一轮部署记录显示曾执行 `docker rm -f codescalpel-frontend codescalpel-server`，随后用裸 `docker run` 重建入口服务。

## 根因判断

直接根因是 `codescalpel-server` 与 `codescalpel-frontend` 容器实体已经不存在，因此 Docker daemon 开机时没有可重启的入口容器。

更深一层原因是上一轮部署将原 compose 托管的入口容器删除后，用裸 `docker run` 启动了同名容器，使入口服务脱离了 `deployments` compose project 的生命周期管理。裸容器没有仓库 compose 文件中的 `restart: unless-stopped` 与 project 标签保护；一旦被清理或没有按 restart policy 恢复，开机后就不会自动重建。

## 排除项

1. 不是 Docker daemon 没开机自启：`systemctl is-enabled docker` 返回 `enabled`，`systemctl is-active docker` 返回 `active`。
2. 不是所有服务都没起来：依赖服务已经恢复。
3. 不是业务进程健康检查失败后的反复重启：入口容器不存在，而不是 unhealthy 或 exited。

## 影响范围

影响 `3000` Web UI 与 `8080` API。数据库、Neo4j、MinIO、Redis 与 worker 栈已运行，不需要重建数据依赖。
