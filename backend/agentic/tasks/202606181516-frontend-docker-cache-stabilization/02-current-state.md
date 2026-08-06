# 现状分析

## 当前实现位置

- 前端 Dockerfile：`web/app/Dockerfile`
- 前端 build context：`web/app`
- 前端 ignore 规则：`web/app/.dockerignore`
- Compose 服务：`deployments/docker-compose.yml` 的 `frontend`
- Docker daemon GC 配置：`/etc/docker/daemon.json`

## 当前 Dockerfile 结构

`web/app/Dockerfile` 已经采用多阶段构建：

- `deps` 阶段：
  - `COPY package*.json ./`
  - `RUN --mount=type=cache,target=/root/.npm npm ci`
- `builder` 阶段：
  - 复制 `deps` 阶段的 `node_modules`
  - `COPY . .`
  - `RUN --mount=type=cache,target=/root/.npm npm run build`
- `runner` 阶段：
  - 只复制 `public`、`.next/static`、`.next/standalone`

这个结构本身是正确方向：只要 `package*.json` 和基础镜像不变，`npm ci` 层理论上应命中 Docker layer cache；`/root/.npm` cache mount 用于降低冷缓存时的网络下载成本。

## 复现实测

本次部署时，日志显示：

- `RUN --mount=type=cache,target=/root/.npm npm ci` 实际执行。
- 输出 `added 1346 packages, and audited 1347 packages in 14s`。

这说明当时依赖层没有命中可用 layer cache，但不代表每次都从互联网完全冷启动下载。npm tarball/metadata 仍可从 BuildKit cache mount 复用。

随后在同一代码状态下连续执行两次构建：

- `docker compose -f deployments/docker-compose.yml build --progress=plain frontend`
- `docker compose --progress=plain -f deployments/docker-compose.yml build frontend`

两次均显示：

- `RUN --mount=type=cache,target=/root/.npm npm ci` 为 `CACHED`
- `RUN --mount=type=cache,target=/root/.npm npm run build` 为 `CACHED`

因此结论是：热缓存状态下不是每次重装；冷缓存、缓存被 GC、基础镜像/lockfile 变化，或 builder cache 不可用时会重新执行 `npm ci`。

## 空间状态

`docker builder du` 显示：

- Build cache total：约 33.6GB
- Reclaimable：约 33.6GB
- Shared：约 7.996GB
- Private：约 25.6GB

最终前端镜像：

- `code-scalpel:latest` 约 371MB。

空间压力主要来自 BuildKit 构建缓存，不是运行态前端镜像本身。

## GC 配置

`/etc/docker/daemon.json` 已配置：

- `builder.gc.enabled = true`
- `builder.gc.defaultKeepStorage = 20GB`
- 针对 `source.local` 保留 168 小时
- 针对 `frontend` 保留 72 小时
- 最后一条 `{ "all": true }`

当前 cache 仍高于 20GB，说明 Docker builder GC 不是同步硬上限；它会在构建器触发清理时按策略回收，不等于每次 build 后立即降到 20GB 以下。

## 额外问题

前端镜像使用 `node:18-alpine`。当前依赖树中多个包要求 Node 20/22，`npm ci` 会输出大量 `EBADENGINE` warning。这不是本次“依赖是否每次重装”的根因，但会持续污染构建日志，并可能成为后续依赖升级的兼容风险。

## 影响上下游

- 普通热缓存构建：依赖层可跳过，速度很快。
- 冷缓存构建：会重新执行 `npm ci`，耗时约 14 秒，并可能消耗网络与缓存空间。
- 代码改动但 `package*.json` 不变：按当前 Dockerfile 结构，依赖层应保持可缓存，只有 `COPY . .` 后的 builder 阶段需要重跑。
- lockfile 或基础镜像变化：依赖层必须重跑，这是正确行为。
