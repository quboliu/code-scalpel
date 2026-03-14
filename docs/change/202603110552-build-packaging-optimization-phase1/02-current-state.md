# 202603110552-build-packaging-optimization-phase1 现状分析

## 当前功能实现位置

- 后端镜像构建：
  - `deployments/docker/Dockerfile.server`
  - `deployments/docker/Dockerfile.worker`
- 前端镜像构建：
  - `web/app/Dockerfile`
- 本地编排：
  - `deployments/docker-compose.yml`
- 忽略规则：
  - 根目录 `.dockerignore`
  - 当前缺失 `web/app/.dockerignore`

## 关键代码路径

### server

- 以 `golang:1.25.5-alpine` 为 builder，执行 `go mod download` 和 `go build`。
- 再复制二进制到 distroless 运行时镜像。

### worker

- builder 阶段安装并下载 `gotip`。
- runtime 阶段再次安装并下载一次 `gotip`。
- `docker history` 显示 runtime 的 `gotip download` 单层约 `1GB`，是当前最显著的额外成本。

### frontend

- `web/app/next.config.js` 已启用 `output: 'standalone'`。
- 但 `web/app/Dockerfile` 仍复制整套 `node_modules` 与 `.next`，没有使用 standalone 产物。
- `web/app` 目录没有自己的 `.dockerignore`，因此 `node_modules` 与 `.next` 会进入 build context。

## 数据流/调用链

- `docker compose build server generation-worker frontend`
  - 读取各自 Dockerfile
  - 根据 build context 打包上下文
  - 执行依赖安装/编译
  - 生成镜像供 `docker compose up` 使用

## 已知问题

- 根工作区约 `2.0G`，其中 `.tmp` 约 `1.1G`、`web` 约 `707M`；这些内容对 Go 服务镜像构建并非必要。
- `generation-worker` 下载并编译 `gotip` 两次，构建耗时高且镜像层膨胀明显。
- Go/Node 构建步骤没有显式使用 BuildKit cache mount。
- 前端未利用 Next.js standalone 输出，运行镜像不够精简。

## 相关模块、接口、配置、表结构

- 本次不涉及业务接口、数据库表结构和配置语义变更。
- 仅涉及 Dockerfile 与忽略规则。

## 可能受影响的上下游

- 本地开发者的 `docker compose build/up`
- 后续 CI/CD 若复用相同 Dockerfile，也会直接受益
- 联调阶段的前端页面访问与 generation-worker 运行时工具链
