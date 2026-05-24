# 方案设计

## 候选方案对比

| 方案 | 内容 | 优点 | 缺点 |
| --- | --- | --- | --- |
| 方案 A | Hocuspocus sidecar + Database extension + 自定义内部 HTTP 调用 | 符合 brief；不改 Go/前端；接口 body/header 完全可控 | markdown 派生需要自行从 Y.Doc 提取 |
| 方案 B | 直接使用 Hocuspocus Webhook extension 发送 revision | 使用官方 extension | 默认 payload/signature 与本项目内部 RPC header/body 不匹配 |
| 方案 C | 把 Hocuspocus 嵌入 Go 后端 | 启动链路少一个服务 | 违反“不改 Go 代码”和 sidecar 目标 |

## 最终方案与选择理由

采用方案 A。持久化严格使用 Database extension；认证、snapshot 内部 RPC 与 revision POST 由 `index.js` 控制，以满足 `X-Internal-Token`、body 字段和 JWT claim 校验要求。保留 `@hocuspocus/extension-webhook` 依赖，供后续若改成官方 webhook 协议时使用，但本次不强行套用不匹配的 payload。

## 变更点清单

- 新增 `deployments/hocuspocus/package.json`。
- 新增 `deployments/hocuspocus/index.js`。
- 新增 `deployments/hocuspocus/Dockerfile`。
- 新增 `deployments/hocuspocus/.dockerignore`。
- 新增 `deployments/hocuspocus/README.md`。
- 修改 `deployments/docker-compose.yml`：
  - `server.environment` 增加 `HOCUSPOCUS_JWT_SECRET` 与 `INTERNAL_TOKEN`。
  - 新增 `hocuspocus` service。

## 接口、数据结构与配置变更

- WebSocket：默认监听 `0.0.0.0:1234`。
- JWT：HS256，secret 为 `HOCUSPOCUS_JWT_SECRET`，要求 `sub`、`doc`、`exp`。
- Snapshot GET 响应兼容 JSON `{ ydoc_base64, snapshot_revision_id }` 或纯 base64 字符串。
- Snapshot POST body：`{ item_id, ydoc_base64, snapshot_revision_id }`。
- Revision POST body：`{ item_id, markdown, snapshot_revision_id }`。
- 所有内部 HTTP 调用带 `X-Internal-Token`。

## 兼容性影响

- 不改 Go/前端代码，不影响现有编译路径。
- Compose 新增端口 `1234:1234`，若宿主机已有占用，需要部署方调整端口。
- `server` 环境变量新增但当前 Go 未读取，不应改变现有后端行为。

## 回滚方案

- 删除 `hocuspocus` service。
- 删除 `server.environment` 中新增的 `HOCUSPOCUS_JWT_SECRET` 与 `INTERNAL_TOKEN`。
- 删除 `deployments/hocuspocus/` 目录。

## 验证方案

- 执行 `docker build .` 于 `deployments/hocuspocus/`。
- 执行 `docker compose -f deployments/docker-compose.yml config`。
- 检查 `git diff --stat` 与 `git diff --name-only`，确认没有 Go/前端代码改动。
