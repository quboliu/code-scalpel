# 02 现状分析

- **task-id**：202607060012-prod-environment-profile

- 主 `docker-compose.yml` server 服务 env（dev 假设）：`ENVIRONMENT=development`（:147）、`DEMO_USER_ENABLED=true` + demo 凭证（:177-180）、`JWT_SECRET=${JWT_SECRET:-}`（:167 已透传）、`CORS_ALLOWED_ORIGINS=${...:-http://localhost:3000,http://192.168.67.3:3000}`（:168 有 localhost 兜底）、`HOCUSPOCUS_JWT_SECRET/INTERNAL_TOKEN=${...:-}`（已透传）。
- 弱口令：NEO4J_PASSWORD/MINIO_SECRET_KEY=Admin123456! 硬编码在多个服务；MinIO CORS `*`。
- config：`DemoUser.Enabled env:"DEMO_USER_ENABLED" envDefault:"false"`（默认关，dev compose 显式开）；A5 `ValidateSecurity` 仅在 `Environment==production`（非 dev/test）激活 secret 长度/空值/CORS 通配硬门。
- 无 prod/override compose；A5 已产 `deployments/reverse-proxy/`（Caddy/nginx TLS 参考）+ `.env.example`（含 ENVIRONMENT=production 指引）。

## 关键事实

- prod profile 只需 override 少数键即可激活全部安全门（A5 硬门读 ENVIRONMENT）；
- secret 透传已就绪（A5 做的 `${VAR:-}`），prod override 只需去掉 CORS 的 localhost 兜底 + 关 demo + 翻 ENVIRONMENT + 强口令占位。
