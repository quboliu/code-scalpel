# 验证记录

## 构建缓存验证

执行：

- `docker compose -f deployments/docker-compose.yml build --progress=plain frontend`
- `docker compose --progress=plain -f deployments/docker-compose.yml build frontend`

结果：

- `RUN --mount=type=cache,target=/root/.npm npm ci` 均显示 `CACHED`。
- `RUN --mount=type=cache,target=/root/.npm npm run build` 均显示 `CACHED`。
- 构建在约 1 秒内完成。

结论：同一代码状态下，前端依赖安装不会每次重跑；热缓存有效。

## 缓存空间验证

执行：

- `docker builder du`
- `docker inspect code-scalpel:latest`
- `docker image ls code-scalpel`

结果：

- builder cache total 约 33.6GB，reclaimable 约 33.6GB。
- `code-scalpel:latest` 最终镜像约 371MB。

结论：空间压力主要来自构建缓存；最终镜像体积不是主要矛盾。

## 配置验证

执行：

- 查看 `web/app/Dockerfile`
- 查看 `web/app/.dockerignore`
- 查看 `deployments/docker-compose.yml`
- 查看 `/etc/docker/daemon.json`
- 查看 Docker / Compose 版本

结果：

- Dockerfile 已按依赖层优先的方式组织。
- `.dockerignore` 排除了 `node_modules` 与 `.next`。
- daemon 已启用 builder GC，默认保留 20GB。
- Docker server 版本为 29.2.0，Compose 版本为 v5.0.2。

## 代码验证

本任务没有代码或配置改动，不需要执行业务测试。上一轮 Cards 功能已完成 3000 部署和真实浏览器冒烟。
