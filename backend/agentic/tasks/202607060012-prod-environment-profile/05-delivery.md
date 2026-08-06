# 05 交付总结

- **task-id**：202607060012-prod-environment-profile
- **闭环状态**：已完成本轮 codex 实施范围；隔离硬门启动验证按 03 设计由组长另做。

## 需求分析摘要

生产环境必须脱离默认 dev compose，显式启用 `ENVIRONMENT=production`，关闭 demo 账号，并让 JWT、Hocuspocus、internal token、Neo4j、MinIO、Grafana 等生产 secret 全部来自环境变量且缺失即失败。prod profile 必须以 override 形式叠加主 compose，避免复制整份服务定义造成 dev/prod 漂移。

## 现状分析摘要

主 `deployments/docker-compose.yml` 面向开发，存在 `ENVIRONMENT=development`、`DEMO_USER_ENABLED=true`、`Admin123456!` 弱口令、`localhost:3000` CORS 兜底、MinIO wildcard CORS 初始化。`server` 与 worker 类服务使用 list 形式 environment；实测 Docker Compose 在 base list + override map 时按 key 合并，适合本次 prod override。

## 设计方案摘要

按 03 设计新增 `deployments/docker-compose.prod.yml`，只覆盖生产差异键；新增 `deployments/.env.prod.example`，只留空位和 `openssl rand -base64 48` 指引；新增 `deployments/PRODUCTION.md`，说明部署命令、TLS 反代前置和上线前检查。为保证 `.env.prod.example` 可入库，额外给 `.gitignore` 加精确例外，不放开真实 `.env.prod`。

## 实施内容

- `deployments/docker-compose.prod.yml`：覆盖 server、hocuspocus、neo4j、minio、minio-init、所有引用 Neo4j/MinIO 弱口令的 worker/generation-worker，以及 Grafana 管理员密码；所有生产 secret 用 `${VAR:?}` 强制；MinIO init 去掉 wildcard CORS；server 关闭 demo 并清空 demo password。
- `deployments/.env.prod.example`：列出所有必配变量，全部空值，无明文口令。
- `deployments/PRODUCTION.md`：补生产部署命令、reverse-proxy/TLS 前置说明、上线前检查与回滚说明。
- `.gitignore`：新增 `!deployments/.env.prod.example`，确保模板文件可跟踪。

## 验证结果

已实跑 `docker compose config` 正向与负向验证。带完整临时 env 时渲染合法，server 为 production、demo 关闭、secret 来自 env、主 compose 其它 env 未丢、无 `Admin123456!`、无 `localhost:3000` CORS 兜底、无 MinIO wildcard CORS 命令；缺失必需 env 时按 `${VAR:?}` 报错拒绝渲染。未启动 prod 栈，未 commit/push。

## 闭环结论

本轮 codex 负责的 prod profile 文件、example、生产说明与最小验证已闭环。后续正式上线前仍需组长按 03 设计执行隔离硬门启动验证和生产发布审批。
