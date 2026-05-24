# 现状分析

## 当前实现位置

- `deployments/docker-compose.yml` 已定义基础设施、Go 后端 `server`、worker、frontend 与渲染器服务。
- 当前没有 `deployments/hocuspocus/` 目录。
- `tasks/202605241047-space-storage-m2-collab/` 已存在本次 M2 主任务目录。

## 关键代码路径

- Compose 中 Go 后端 service 名称为 `server`，容器端口为 `8080`。
- `server.environment` 目前已有 `JWT_SECRET`，但没有 `HOCUSPOCUS_JWT_SECRET` 与 `INTERNAL_TOKEN`。
- Compose 网络为 `codescalpel`，新增 sidecar 应接入该网络，通过 `http://server:8080` 调用后端。

## 数据流与调用链

1. 前端后续通过后端取得协作 JWT。
2. 客户端连接 Hocuspocus WebSocket，传入 token 与 document name。
3. Hocuspocus 在 `onAuthenticate` 校验 token，要求 `payload.doc` 与 document name 一致。
4. Hocuspocus Database extension 在加载文档时向后端 GET snapshot。
5. 文档变更后，Hocuspocus 通过防抖 store 向后端 POST snapshot。
6. 可选 revision 派生由 `onChange` 防抖 POST 到后端内部 revision 端点。

## 已知问题

- 后端内部 snapshot/revision endpoint 尚未实现，sidecar 当前只能完成部署骨架与接口调用约定。
- 现有 `server` service 无 healthcheck；brief 要求新增 sidecar 依赖 `server.service_healthy`，这可能影响实际启动等待行为。

## 相关模块、接口与配置

- 新增配置变量：`HOCUSPOCUS_PORT`、`HOCUSPOCUS_JWT_SECRET`、`BACKEND_URL`、`INTERNAL_TOKEN`、`DEBOUNCE_MS`、`DEBOUNCE_BYTES`。
- 后端内部接口约定：
  - `GET /internal/space/collab/snapshot?item_id=<id>`
  - `POST /internal/space/collab/snapshot`
  - `POST /internal/space/collab/revision`

## 可能受影响上下游

- 上游：后端 token 签发与内部 endpoint 实现。
- 下游：未来前端协作编辑连接逻辑。
- 运维：docker compose 启动顺序与端口 `1234` 暴露。
