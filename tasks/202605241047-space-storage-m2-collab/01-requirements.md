# 需求分析

## 需求背景

M2 协作编辑需要一个基于 Hocuspocus/Yjs 的 WebSocket 协作服务。该服务应作为独立 Node.js sidecar 接入现有 docker compose 部署，由后端负责签发 JWT、校验内部 RPC token，并在后续补齐 snapshot/revision 端点。

## 目标

- 新增 `deployments/hocuspocus/`，包含 Node.js sidecar 的 `package.json`、`index.js`、`Dockerfile`、`.dockerignore` 与 `README.md`。
- Hocuspocus 监听 `1234`，支持 `HOCUSPOCUS_PORT` 覆盖。
- 使用 HS256 JWT 做 `onAuthenticate` 校验，要求 payload 包含 `sub`、`doc` 与有效 `exp`。
- 使用 Hocuspocus Database extension 通过后端内部接口加载与保存 Yjs binary snapshot。
- 内部 HTTP 调用统一带 `X-Internal-Token` header。
- 在 `deployments/docker-compose.yml` 新增 `hocuspocus` service，并向 `server` environment 注入 `HOCUSPOCUS_JWT_SECRET` 与 `INTERNAL_TOKEN`。
- 验证 `docker build` 与 `docker compose config` 至少达到可执行或明确记录阻塞。

## 非目标

- 不修改 Go 代码。
- 不修改前端代码。
- 不实现自定义 Awareness 协议。
- 不新增单元测试。
- 不创建额外子任务目录。

## 输入输出

- 输入：客户端通过 Hocuspocus Provider 连接 WebSocket 时传入 JWT token；Hocuspocus 使用 document name 作为 `item_id`。
- 输出：sidecar 从后端 GET snapshot，向后端 POST snapshot；可选地在变更后 POST markdown revision。

## 影响范围

- 新增部署目录 `deployments/hocuspocus/`。
- 修改 `deployments/docker-compose.yml` 的 `server.environment` 与新增 `hocuspocus` service。
- 任务文档落盘于 `tasks/202605241047-space-storage-m2-collab/`。

## 约束条件

- Node 版本必须为 20 或以上。
- Dockerfile 基于 `node:20-alpine`，依赖需避免需要 Python/native build toolchain。
- 只接入 sidecar 和 compose 配置，不碰后端业务实现。
- 文档使用新加坡中文。

## 风险点

- 后端 snapshot/revision 端点尚未实现，运行期协作链路需要后续 Go 代码补齐后才能端到端通过。
- `server` service 当前没有 healthcheck，但 brief 指定 hocuspocus `depends_on.server.condition=service_healthy`；本次按 brief 添加，实际 `docker compose up` 是否能等待成功取决于后续是否补齐 server healthcheck。
- Hocuspocus v2 的 Webhook extension 不适合直接发送本项目要求的自定义 body 与 `X-Internal-Token` header，因此 markdown revision 采用 sidecar 内部 `onChange` 防抖 POST。

## 验收标准

- `deployments/hocuspocus/Dockerfile` 能完成 `docker build`，或记录环境阻塞。
- `docker compose config` 能解析无 error，或记录具体错误。
- `deployments/docker-compose.yml` 包含 hocuspocus service 与 server 所需环境变量。
- 无 Go/前端代码改动。
