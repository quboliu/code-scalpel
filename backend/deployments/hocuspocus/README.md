# Hocuspocus sidecar

这个目录提供 Code Scalpel M2 协作编辑用的独立 Node.js sidecar。服务基于 Hocuspocus/Yjs，负责 WebSocket 协作同步、JWT 认证、Yjs snapshot 持久化，以及可选 markdown revision 派生回写。

## 启动

本地直接启动：

```bash
npm install
npm start
```

Docker 构建：

```bash
docker build .
```

Compose 集成由 `deployments/docker-compose.yml` 的 `hocuspocus` service 提供，默认暴露 `1234:1234`。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOCUSPOCUS_PORT` | `1234` | WebSocket 监听端口 |
| `HOCUSPOCUS_JWT_SECRET` | `dev-secret-change-me` | HS256 JWT secret，生产必须覆盖 |
| `BACKEND_URL` | `http://localhost:8080` | Go 后端内部 HTTP 地址 |
| `INTERNAL_TOKEN` | `internal-dev-secret-change-me` | 内部 RPC token，作为 `X-Internal-Token` 发送 |
| `DEBOUNCE_MS` | `3000` | snapshot/revision 防抖毫秒数 |
| `DEBOUNCE_BYTES` | `65536` | 累计 Yjs update 字节数达到该值时提前触发保存 |
| `LOG_LEVEL` | `info` | pino 日志等级 |

## 认证协议

客户端连接 Hocuspocus Provider 时传入 JWT token。token 使用 HS256 签名，payload 至少包含：

```json
{
  "sub": "user-id",
  "doc": "item-id",
  "exp": 1770000000
}
```

`doc` 必须与 Hocuspocus document name 完全一致，否则 `onAuthenticate` 会抛错并由 Hocuspocus 自动断开连接。

## 后端内部协议

所有内部请求都会携带：

```http
X-Internal-Token: <INTERNAL_TOKEN>
```

加载 snapshot：

```http
GET /internal/space/collab/snapshot?item_id=<item-id>
```

推荐响应：

```json
{
  "ydoc_base64": "<base64 encoded Yjs update>",
  "snapshot_revision_id": "revision-id"
}
```

保存 snapshot：

```http
POST /internal/space/collab/snapshot
Content-Type: application/json

{
  "item_id": "item-id",
  "ydoc_base64": "<base64 encoded Yjs update>",
  "snapshot_revision_id": "previous-revision-id-or-null"
}
```

写入 markdown revision：

```http
POST /internal/space/collab/revision
Content-Type: application/json

{
  "item_id": "item-id",
  "markdown": "# derived markdown",
  "snapshot_revision_id": "current-revision-id-or-null"
}
```

当前 revision 派生优先读取 Y.Doc 中的 `markdown`、`content`、`default` 文本字段。后续若前端采用不同 Yjs schema，需要同步调整 `deriveMarkdown`。
