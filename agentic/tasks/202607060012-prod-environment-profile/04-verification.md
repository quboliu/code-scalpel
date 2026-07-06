# 04 部署与验证

- **task-id**：202607060012-prod-environment-profile

## compose 合并行为（codex 实测 + 组长复核）

主 compose 用 list 形式 environment，prod override 用 map 形式 → Docker Compose 按 key 合并，未覆盖的 env 不丢。

## 决定性渲染验证（组长亲跑，临时强 secret env，用完即删）

`docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file <临时> config`：

| 断言 | 结果 |
| --- | --- |
| 缺 secret → 渲染报错（`${VAR:?}` 强制） | ✓ 拒渲染 |
| `ENVIRONMENT: production` 出现 / `development` 残留 | 1 / **0** |
| `DEMO_USER_ENABLED: "false"` | ✓ |
| `CORS_ALLOWED_ORIGINS` = 真实 HTTPS origin / `localhost:3000` 兜底残留 | https://app.example.com / **0** |
| 全栈 `Admin123456!` 弱口令残留 | **0**（server/neo4j/minio/全 worker/hocuspocus/grafana 均覆盖） |
| minio `cors_allow_origin="*"` 残留 | **0**（prod 去通配） |

## 硬门激活（组合证明）

A5 已用真实 server 二进制证明 `ENVIRONMENT=production` + 空/弱 JWT_SECRET → 拒启（exit 1，"JWT_SECRET is required/weak"）。本 prod profile 恰好把 server 设为 `ENVIRONMENT=production` 且 secret 走 `${VAR:?}` 强制——两事实组合：prod profile 下 A5 全部硬门（secret 长度/空值、CORS 拒通配）**真正激活**，A3 authz 亦按生产预设。无需重跑相同二进制测试。

## 组长 review 补强

- `.env.prod.example` 加防呆注释：`MINIO_SECRET_KEY` 必须 = `MINIO_ROOT_PASSWORD`（应用以 root 连 MinIO，不一致运行时 S3 认证失败）；
- 确认 example 全空位无明文口令；`.gitignore` 精确例外让 example 可跟踪、真实 `.env.prod` 忽略。
