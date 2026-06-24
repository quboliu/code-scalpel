# 202603110552-build-packaging-optimization-phase1 需求分析

## 需求背景

当前联调过程中，前后端镜像构建明显偏慢，尤其是 `generation-worker` 与前端镜像。构建等待时间已经开始影响功能验证和迭代效率，需要在不改变现有功能行为的前提下，优化镜像打包与本地构建流程。

## 目标

- 缩短 `server`、`generation-worker`、`frontend` 的镜像构建时间。
- 降低不必要的 Docker build context 体积。
- 保持当前运行方式、入口命令和核心功能语义不变。
- 保持现有联调能力，不引入需要额外人工步骤的新流程。

## 非目标

- 不修改业务接口、数据库结构或生成逻辑。
- 不改动部署拓扑，不新增新的运行组件。
- 不做 CI 平台改造，不接入远程缓存服务。

## 输入输出

### 输入

- 当前仓库中的 Dockerfile、compose 配置、`.dockerignore` 与前端 Next.js 构建配置。
- 现有本地镜像构建行为与构建耗时现象。

### 输出

- 优化后的 Dockerfile 与忽略规则。
- 构建/镜像体积优化的验证记录。
- 对功能兼容性的验证结论。

## 影响范围

- `deployments/docker/Dockerfile.server`
- `deployments/docker/Dockerfile.worker`
- `web/app/Dockerfile`
- 仓库根目录 `.dockerignore`
- `web/app/.dockerignore`

## 约束条件

- 必须保证 `server`、`worker`、`frontend` 镜像可正常构建。
- `generation-worker` 运行时仍需保留对较新 Go 工具链的支持能力。
- 前端容器仍需保留当前 Next.js 产物启动方式的可用性。

## 风险点

- `worker` 运行时若错误处理 `gotip` 拷贝，可能导致分析阶段无法使用新工具链。
- 前端切换到 `standalone` 产物后，若静态资源路径处理不完整，可能导致页面资源缺失。
- `.dockerignore` 收紧过度可能导致构建缺少必要文件。

## 验收标准

- `docker build`/`docker compose build` 能成功构建 `server`、`generation-worker`、`frontend`。
- `generation-worker` 运行镜像中仍可执行 `go version`。
- 前端镜像可成功启动并提供页面。
- 构建日志与镜像结构能证明重复工作和无效上下文已减少。
