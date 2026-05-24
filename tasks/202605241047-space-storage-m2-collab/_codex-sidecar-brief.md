# Brief：Hocuspocus Node.js sidecar（你是 codex）

## 任务

把 Hocuspocus（基于 Yjs 的 WebSocket collab server）作为独立 Node.js sidecar 加入项目，**只新增文件**，**不改 Go 代码 / docker-compose.yml 现有 service**。

## 范围

### 1. 新目录 `deployments/hocuspocus/`

包含：

a. **`package.json`**：
   - 依赖：`@hocuspocus/server` ^2 / `@hocuspocus/extension-database` ^2 / `@hocuspocus/extension-webhook` ^2 / `pino` ^9
   - scripts: `"start": "node index.js"`
   - engines: node ≥ 20

b. **`index.js`**：Hocuspocus server 启动：
   - 监听端口 `1234`（env `HOCUSPOCUS_PORT` 可覆盖）
   - **认证**：onAuthenticate 验证客户端传的 JWT token（HS256，secret = env `HOCUSPOCUS_JWT_SECRET`）。
     payload claim 要求：`{ sub: <user_id>, doc: <item_id> }` + 过期时间。
     不通过 → throw（Hocuspocus 自动断连）
   - **持久化**：用 Database extension。
     - fetch(doc) → `GET ${BACKEND_URL}/internal/space/collab/snapshot?item_id=<id>` 拿 ydoc binary（Base64 编码）
     - store(doc) → `POST ${BACKEND_URL}/internal/space/collab/snapshot` body `{ item_id, ydoc_base64, snapshot_revision_id }`
     - debounce 3000 ms（or 64 KB increment cap，二选一先到）—— 用 `debounce` option
   - **Webhook**（可选）：onChange 时把 markdown 派生写入后端 revision
     - `POST ${BACKEND_URL}/internal/space/collab/revision` body `{ item_id, markdown, snapshot_revision_id }`
     - 同样的 debounce
   - 内部 RPC 调用必须带 header `X-Internal-Token: ${INTERNAL_TOKEN}`（env），后端验证

c. **`Dockerfile`**：
   - FROM node:20-alpine
   - 复制 package.json + npm install + 复制 index.js
   - EXPOSE 1234
   - CMD ["npm", "start"]

d. **`.dockerignore`**：node_modules

e. **`README.md`**：sidecar 用途 / 启动 / env / 协议说明

### 2. 改 `deployments/docker-compose.yml`

加 hocuspocus service（不破坏既有）：

```yaml
hocuspocus:
  build:
    context: ./hocuspocus
  container_name: codescalpel-hocuspocus
  environment:
    HOCUSPOCUS_PORT: 1234
    HOCUSPOCUS_JWT_SECRET: ${HOCUSPOCUS_JWT_SECRET:-dev-secret-change-me}
    BACKEND_URL: http://server:8080
    INTERNAL_TOKEN: ${INTERNAL_TOKEN:-internal-dev-secret-change-me}
    DEBOUNCE_MS: 3000
    DEBOUNCE_BYTES: 65536
  ports:
    - "1234:1234"
  depends_on:
    server:
      condition: service_healthy
  networks:
    - codescalpel
  restart: unless-stopped
```

后端的 environment 也加 `HOCUSPOCUS_JWT_SECRET` / `INTERNAL_TOKEN`（同样默认值），但**不改后端 depend_on**（防止启动顺序循环）。

## 不要做的事

- ❌ 不要改 Go 代码（我会做 token/webhook endpoint）
- ❌ 不要改前端代码（M2-v2 单独做）
- ❌ 不要做 Yjs Awareness 自定义协议（用 Hocuspocus 默认）
- ❌ 不要做单测（端到端测试 M2 收口时人工）

## 必做的事

- ✅ Dockerfile 必须能 `docker build .` 通过（**注意 alpine 无 python，某些 native 包不行；优先纯 JS deps**）
- ✅ `docker compose config` 必须解析无 error

## 沟通

- 完工只回 "M2-sidecar done" 或描述阻塞
- 不要建多余的 sub-task 目录（M2 集成在主 task `202605241047-space-storage-m2-collab` 下）

## 现状速览

- repo 根：本项目（go.mod / Go 后端 + Next.js 前端 / pkg/api/space / docker-compose.yml）
- 后端是 Go Gin，端口 8080，service name `server`
- pkg/cache 已有 Redis client（go-redis v9）
- pkg/storage/s3 已有 MinIO client
- internal/config 已加 RedisConfig
- 你写完后我会加：
  - Go: ProjectSpaceCollabDoc model + GET /space/items/:id/collab-token + POST /internal/space/collab/snapshot endpoints

干吧。
