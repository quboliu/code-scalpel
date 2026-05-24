# 交付总结与闭环

## 变更说明

本次新增 Hocuspocus Node.js sidecar，用于 M2 协作编辑 WebSocket 同步、JWT 认证、Yjs snapshot 持久化，以及可选 markdown revision 派生回写。

交付涉及文件：

- `deployments/hocuspocus/package.json`
- `deployments/hocuspocus/index.js`
- `deployments/hocuspocus/Dockerfile`
- `deployments/hocuspocus/.dockerignore`
- `deployments/hocuspocus/README.md`
- `deployments/docker-compose.yml`
- `tasks/202605241047-space-storage-m2-collab/01-requirements.md`
- `tasks/202605241047-space-storage-m2-collab/02-current-state.md`
- `tasks/202605241047-space-storage-m2-collab/03-design.md`
- `tasks/202605241047-space-storage-m2-collab/04-verification.md`
- `tasks/202605241047-space-storage-m2-collab/commands.md`

为什么这么改：

- Hocuspocus 必须作为独立 sidecar，不侵入 Go 后端与前端。
- Database extension 负责 Yjs snapshot 加载与保存，HTTP body/header 按本项目内部 RPC 约定自行控制。
- JWT 使用 Node 内置 `crypto` 验证 HS256，避免新增 native 依赖。
- Compose 新增 service，并给后端注入后续 token 签发与内部验证所需环境变量。

配置/接口/数据变更：

- 新增 compose service：`hocuspocus`。
- 新增端口映射：`1234:1234`。
- 新增环境变量：`HOCUSPOCUS_JWT_SECRET`、`INTERNAL_TOKEN`、`BACKEND_URL`、`DEBOUNCE_MS`、`DEBOUNCE_BYTES`。
- 无数据库结构变更。
- 无 Go 公共接口实现变更；后端内部接口仅在 README 和 sidecar 调用中约定。

回滚预案：

- 删除 `deployments/hocuspocus/`。
- 从 `deployments/docker-compose.yml` 删除 `hocuspocus` service。
- 从 `server.environment` 删除 `HOCUSPOCUS_JWT_SECRET` 与 `INTERNAL_TOKEN`。

已知限制：

- 当前环境 Docker socket 权限不足，未能完成 `docker build .` 实测。
- 后端 endpoint 尚未实现，端到端协作链路需后续 Go 改动完成后验证。
- `server` 当前无 healthcheck，但 hocuspocus 按 brief 使用 `service_healthy` 依赖；实际启动前需确认后端 healthcheck 策略。

## 闭环验收

需求完成情况：

- 新增 sidecar 文件：已完成。
- JWT 认证：已完成。
- Database extension 持久化：已完成。
- 内部 RPC header：已完成。
- Compose 新增 hocuspocus service：已完成。
- 后端 environment 注入：已完成。
- 不改 Go/前端代码：本次未主动修改；执行过程中曾观察到 Go 相关既有脏文件，后续 HEAD 已包含一笔 M2 提交。

验收项：

- `docker compose config`：通过。
- `node --check index.js`：通过。
- `docker build .`：因 Docker socket 权限阻塞，未闭环。

验证证据：

- Compose config 输出包含 `hocuspocus` service 与 server 新增环境变量。
- Node 语法检查无输出且退出码为 0。
- Docker build 返回 `permission denied while trying to connect to the docker API at unix:///var/run/docker.sock`。

遗留问题：

- 需要在具备 Docker 权限的环境复跑 `cd deployments/hocuspocus && docker build .`。
- 需要后续 Go 实现 snapshot/revision endpoint 与 token 签发。

上线建议：

- 在 Docker build 通过前，不建议标记为完整可发布。
- 后端 endpoint 合入后，再做 M2 端到端人工验证。

后续待办：

- Go 后端补齐 collab token 与内部 snapshot/revision endpoint。
- 前端 M2-v2 接入 Hocuspocus Provider。
