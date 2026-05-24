# 部署与验证

## 构建/编译检查

- `node --check deployments/hocuspocus/index.js`：通过，`index.js` 语法检查无错误。
- `docker build .`（工作目录 `deployments/hocuspocus/`）：未能完成。失败原因是当前用户无法访问 Docker socket：

```text
ERROR: permission denied while trying to connect to the docker API at unix:///var/run/docker.sock
```

该失败来自本机 Docker 权限，不是 Dockerfile 解析或 npm install 报错。由于当前会话不允许提权，无法继续完成镜像构建验证。

## 单元测试

本任务 brief 明确要求不做单测。本次未新增单元测试。

## 集成测试

后端 snapshot/revision endpoint 尚未由本任务实现，不能进行端到端协作测试。本次仅验证 sidecar 配置与 compose 解析。

## 核心场景冒烟验证

- `docker compose -f deployments/docker-compose.yml config`：通过，compose 能解析，生成配置中包含 `hocuspocus` service、`server` 新增环境变量、端口 `1234:1234` 与 `codescalpel` 网络。
- `git diff --name-only`：工作区存在 Go 相关既有脏文件；本次未修改 Go/前端代码，新增文件集中在 `deployments/hocuspocus/` 与任务文档，compose 仅做指定环境变量和 sidecar service 增量。

## 部署步骤记录

预期部署步骤：

1. 确保部署环境设置生产级 `HOCUSPOCUS_JWT_SECRET` 与 `INTERNAL_TOKEN`。
2. 后端补齐 JWT 签发与内部 snapshot/revision endpoint。
3. 在 `deployments/` 下执行 `docker compose up -d hocuspocus` 或整体启动。

## 实际验证结果

- Compose 配置解析：已通过。
- Node 语法检查：已通过。
- Docker 镜像构建：当前环境因 Docker socket 权限阻塞，等待有 Docker 权限的环境复跑。

## 风险与替代验证

- 风险：未能在当前环境证明 `docker build .` 完整通过。
- 替代验证：Dockerfile 采用纯 `node:20-alpine`、`npm install --omit=dev` 与纯 JS 依赖；`index.js` 语法已通过，compose build context 已被 `docker compose config` 正确解析。
- 上线结论：代码已就绪，但在完成有权限环境的 `docker build .` 前，不应标记为完整可发布。
