# 202603110552-build-packaging-optimization-phase1 方案设计

## 候选方案对比

### 方案 A：仅增加缓存

- 做法：为 Go/Node 构建步骤增加 cache mount。
- 优点：改动小，风险低。
- 缺点：不能解决 `worker` 重复安装 `gotip` 和前端上下文过大的根因。

### 方案 B：缓存 + 精简上下文 + 复用已有产物

- 做法：
  - Go Dockerfile 增加 cache mount。
  - `worker` runtime 直接复用 builder 阶段已下载的 `gotip`。
  - 前端改为使用 Next standalone 产物。
  - 补齐根目录与 `web/app` 的 `.dockerignore`。
- 优点：同时解决耗时、上下文、镜像体积三类问题。
- 缺点：需要验证 `gotip` 拷贝后的运行兼容性，以及前端 standalone 启动无回归。

## 最终方案与选择理由

选择方案 B。

原因：

- 当前最慢的步骤不是单纯“缺缓存”，而是明显存在重复工作和无效上下文。
- 这些优化不改变服务行为，只调整构建产物组织方式，性价比最高。

## 变更点清单

- `Dockerfile.server`
  - 为 `go mod download` 与 `go build` 增加 BuildKit cache mount。
- `Dockerfile.worker`
  - 为 `go mod download` 与 `go build` 增加 BuildKit cache mount。
  - 删除 runtime 阶段重复的 `gotip install/download`。
  - 从 builder 复制 `gotip` 可执行文件与下载后的 SDK。
- `web/app/Dockerfile`
  - 引入 `deps`/`builder`/`runner` 分层。
  - 使用 Next standalone 产物启动。
  - 增加 npm cache mount。
- `.dockerignore`
  - 排除 `.tmp`、无关大目录与无效构建产物。
- `web/app/.dockerignore`
  - 排除 `node_modules`、`.next` 等前端本地产物。

## 接口/数据结构/配置变更

- 无业务接口变更。
- 无数据库变更。
- 无运行时环境变量语义变更。

## 兼容性影响

- 运行入口保持不变：
  - server 仍提供 `8080`
  - worker 仍执行 `worker`
  - frontend 仍提供 `3000`
- 前端运行命令会切换为 standalone `server.js`，但这是 Next 官方产物，兼容当前 `output: 'standalone'` 配置。

## 回滚方案

- 若 `worker` runtime 的 `gotip` 复用方案不稳定，回滚 `deployments/docker/Dockerfile.worker` 到原始“双安装”方案。
- 若前端 standalone 运行异常，回滚 `web/app/Dockerfile` 到复制 `node_modules + .next` 的现有方案。
- 若 `.dockerignore` 排除过多，回滚相关忽略规则。

## 验证方案

- 分别重新构建 `server`、`generation-worker`、`frontend` 镜像。
- 进入 `generation-worker` 镜像执行 `go version`，确认工具链可用。
- 启动前端镜像并验证容器可正常启动。
- 对比构建日志，确认重复的 `gotip` 安装步骤已移除、前端上下文已缩小。
