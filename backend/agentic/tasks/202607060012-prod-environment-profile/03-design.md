# 03 方案设计（P 级）

- **task-id**：202607060012-prod-environment-profile
- **分工**：override 覆盖哪些键、安全激活策略由 Claude 定（本文档）；compose override + example + PRODUCTION.md 重活派 codex；**隔离硬门激活验证** Claude 亲做。

## 变更点（codex 实施）

1. **`deployments/docker-compose.prod.yml`**（新，override，只覆盖必要键，不重复整份服务）：
   - `server.environment`：`ENVIRONMENT=production`；`DEMO_USER_ENABLED=false`；`CORS_ALLOWED_ORIGINS=${CORS_ALLOWED_ORIGINS:?prod 必须显式设真实 HTTPS origin}`（用 `:?` 强制，无兜底）；`JWT_SECRET=${JWT_SECRET:?}`、`HOCUSPOCUS_JWT_SECRET=${HOCUSPOCUS_JWT_SECRET:?}`、`INTERNAL_TOKEN=${INTERNAL_TOKEN:?}`（强制来自 env）；
   - 弱口令收敛：`neo4j.environment NEO4J_AUTH=neo4j/${NEO4J_PASSWORD:?}`、各服务 `NEO4J_PASSWORD=${NEO4J_PASSWORD:?}` / `MINIO_SECRET_KEY=${MINIO_SECRET_KEY:?}` / `MINIO_ROOT_PASSWORD=${MINIO_ROOT_PASSWORD:?}`（override 覆盖弱 Admin123456!，强制 env）；
   - MinIO CORS：override minio-init 去掉 `cors_allow_origin=*`（prod 走反代同源，或设真实 origin）；
   - **只覆盖 server/neo4j/minio/minio-init 等含弱值的服务的对应 env 键**，其余继承主 compose。
2. **`deployments/.env.prod.example`**（新）：列出 prod 必配（JWT_SECRET/HOCUSPOCUS_JWT_SECRET/INTERNAL_TOKEN/NEO4J_PASSWORD/MINIO_SECRET_KEY/MINIO_ROOT_PASSWORD/CORS_ALLOWED_ORIGINS）+ `openssl rand -base64 48` 生成指引；**全部空位，无明文口令**。
3. **`deployments/PRODUCTION.md`**（新）：`docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.prod up -d` 用法 + 前置 A5 reverse-proxy（TLS）+ 上线前检查（复用 reverse-proxy/README「上线前检查」清单：ENVIRONMENT=production 总开关、强 secret、CORS 真实 origin、/metrics 不出公网）。

## 候选对比

| 决策 | 选定 | 理由 |
| --- | --- | --- |
| override vs 整份 prod compose | override（-f 叠加） | 不重复服务定义、防 dev/prod 漂移；只覆盖差异键 |
| secret 兜底 vs `:?` 强制 | `:?`（缺失即 compose 报错拒起） | 生产绝不允许弱兜底静默生效；缺失早失败 |
| demo 账号 | 关（DEMO_USER_ENABLED=false） | 生产不 seed 已知凭证账号 |

## 风险/回滚/灰度/监控

- **风险**：override 漏覆盖某弱口令键 → 生产仍用 Admin123456!。缓解：`compose config` 渲染后 grep 确认无 Admin123456! 残留 + 无 localhost CORS。
- **回滚**：prod 部署不加 `-f docker-compose.prod.yml` 即回 dev；删 override 文件；无应用变更。
- **灰度**：override 是部署时选择，天然可控（先隔离 project 冒烟再正式）。
- **监控**：启动失败（缺 secret / 弱 secret 被 A5 拒）在容器日志即现。

## 验证方案

1. `docker compose -f docker-compose.yml -f docker-compose.prod.yml config`（带 prod env）渲染合法；grep 确认 server 段 `ENVIRONMENT=production`、`DEMO_USER_ENABLED=false`、无 `Admin123456!`、无 `localhost:3000` CORS 兜底；
2. **隔离硬门激活验证**（不碰 dev 主栈）：用 server 二进制或隔离 project：
   - `ENVIRONMENT=production` + 空 JWT_SECRET → 拒启（A5 硬门激活）；
   - + 强 secret → 正常 Load（A3/A5 生效），且 DEMO_USER_ENABLED=false 不 seed；
3. `.env.prod.example` grep 无明文口令；PRODUCTION.md 检查清单完整。
