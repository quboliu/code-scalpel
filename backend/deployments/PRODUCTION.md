# 生产部署说明

本文档只覆盖 Docker Compose 生产 profile。默认 `deployments/docker-compose.yml` 面向本机开发；生产必须叠加 `deployments/docker-compose.prod.yml`，否则 `ENVIRONMENT=development` 会让生产安全硬门休眠。

## 前置条件

- 已准备 `deployments/.env.prod`，并填完 `deployments/.env.prod.example` 中所有空位。
- 每个 secret 单独生成一次：

```bash
openssl rand -base64 48
```

- 已部署 `deployments/reverse-proxy/` 中的 Caddy 或 nginx 参考配置，公网流量先经 TLS 反代，再转发到内网 API、前端与 Hocuspocus 端口。
- `CORS_ALLOWED_ORIGINS` 只写浏览器实际访问的 HTTPS origin；不要写 `*`、`localhost` 或开发机地址。

## 部署命令

从 `deployments/` 目录执行：

```bash
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.prod config
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.prod up -d
```

从仓库根目录执行：

```bash
scripts/compose.sh -f backend/deployments/docker-compose.yml -f backend/deployments/docker-compose.prod.yml --env-file backend/deployments/.env.prod config
scripts/compose.sh -f backend/deployments/docker-compose.yml -f backend/deployments/docker-compose.prod.yml --env-file backend/deployments/.env.prod up -d
```

正式启动前先跑 `config`，确认渲染结果符合上线前检查。

## TLS 反代

生产入口必须由 Caddy、nginx、云负载均衡或同等级组件终结 TLS。应用容器继续监听内网 HTTP/WS 端口，公网只暴露 80/443。

参考文件：

- `deployments/reverse-proxy/Caddyfile.example`
- `deployments/reverse-proxy/nginx.conf.example`
- `deployments/reverse-proxy/README.md`

Hocuspocus 协作 WebSocket 如需公网访问，应由反代提供 `wss://` 地址；不要让浏览器直接访问容器明文端口。

## 上线前检查

- 渲染后的 server 必须是 `ENVIRONMENT=production`，这是 JWT、CORS 等生产硬门的总开关。
- `DEMO_USER_ENABLED=false`，生产不 seed 演示账号。
- `JWT_SECRET`、`HOCUSPOCUS_JWT_SECRET`、`INTERNAL_TOKEN`、`NEO4J_PASSWORD`、`MINIO_SECRET_KEY`、`MINIO_ROOT_PASSWORD`、`GRAFANA_ADMIN_PASSWORD` 均来自 `.env.prod`，且不是仓库内出现过的弱默认字面量。
- `CORS_ALLOWED_ORIGINS` 只包含真实 HTTPS origin；生产不得使用 `*`、`localhost` 或开发机 origin。
- MinIO prod init 不再写入 `cors_allow_origin="*"`。
- `/metrics` 不经公网反代暴露；Prometheus 只走内网直抓。
- API、前端与 WebSocket 的公网访问都已走 HTTPS/WSS。
- 正式 `up -d` 前保留一次 `scripts/compose.sh ... config` 输出或检查记录，便于上线审计和回滚。

## 回滚

本 profile 只通过 compose override 生效，无应用代码和 schema 变更。若生产 profile 需要回退，停止当前栈后移除 `-f docker-compose.prod.yml` 重新部署即可；回退前先确认数据卷与环境变量指向同一套目标环境。
