# 现状分析

## 当前功能实现位置

- 根 Docker ignore 文件：`.dockerignore`
- Compose 文件：`deployments/docker-compose.yml`
- Worker Dockerfile：`deployments/docker/Dockerfile.worker`
- Server Dockerfile：`deployments/docker/Dockerfile.server`

## 关键代码路径

- `docker compose build worker`
- `deployments/docker-compose.yml` 中 `worker.build.context: ..`
- 根目录 `.dockerignore` 过滤 build context
- `deployments/docker/Dockerfile.worker` 执行 `COPY . .`
- BuildKit 生成 `[builder 6/7] COPY . .` 缓存层

## 数据流与调用链

当前链路会把项目根目录交给 Docker build context。由于 `.dockerignore` 没排除 `.claude/`，本地 agent worktree 会随 context 一起参与 `COPY . .`。这些目录不属于应用构建输入，却会扩大 context 与缓存层。

## 已知问题

- 根 `.dockerignore` 已排除 `.git`、`.tmp`、`web`、`web/app/node_modules`、`web/app/.next` 等路径。
- 根 `.dockerignore` 未排除 `.claude/`。
- 根 `.dockerignore` 未排除 `.antigravitycli/`。
- 只排除了 `web/app/node_modules` 和 `web/app/.next`，没有覆盖 worktree 或其他嵌套目录中的 `node_modules`、`.next`。
- 当前 `git status` 显示 `.claude/worktrees/` 与 `.antigravitycli/` 是未跟踪目录，不应进入构建上下文。

## 相关模块、接口、配置、表结构

- 配置：根 `.dockerignore`。
- 接口：无变更。
- 表结构：无变更。
- 部署：重新构建镜像时生效。

## 可能受影响的上下游

- 受影响：所有使用项目根 context 的 Docker 构建。
- 不受影响：运行中容器、数据库、volume、前端源码构建逻辑。

## 证据

- 用户提供证据显示 Build Cache 约 `231.5GB`，最大缓存条目集中在 `[builder 6/7] COPY . .`。
- 当前 compose 确认 `server`、`worker`、`cli` 使用 `context: ..`。
- 当前 Dockerfile 确认 `Dockerfile.worker` 和 `Dockerfile.server` 都存在 `COPY . .`。
