# 01 需求分析

- **task-id**：202607060012-prod-environment-profile
- **级别**：**P**（生产配置 + 部署脚本）
- **来源**：架构评审「无多环境分离、ENVIRONMENT=development 硬编码」、opus A5 二审头号问题（生产硬门全程休眠）、路线图 **P0-7**。

## 背景

主 `docker-compose.yml` 硬编码 `ENVIRONMENT=development` + `DEMO_USER_ENABLED=true` + 弱口令（NEO4J/MINIO=Admin123456!）+ MinIO CORS `*`。后果：我做的整套安全投资**全部休眠**——A5 的 JWT secret 硬门、CORS 拒通配、长度校验只在 `ENVIRONMENT=production` 生效；A3 authz、A4 运行时配置也预设生产。当前无任何 prod profile，安全门无从激活，也无法安全部署。

## 目标

建立 dev/prod 环境分离，让安全投资在生产**真正激活**：

1. `deployments/docker-compose.prod.yml`（override，叠加主 compose）：`ENVIRONMENT=production`（激活 A5 硬门）、`DEMO_USER_ENABLED=false`（不 seed 演示账号）、CORS_ALLOWED_ORIGINS 走真实 HTTPS origin（无 localhost 兜底）、所有 secret（JWT/HOCUSPOCUS/INTERNAL/NEO4J/MINIO）强制来自环境无弱兜底；
2. `deployments/.env.prod.example`：prod 必配项模板（强 secret 生成指引，对齐 A5 reverse-proxy README）；
3. 生产部署文档：`docker compose -f docker-compose.yml -f docker-compose.prod.yml up` 用法 + 前置反代（A5 deployments/reverse-proxy/）+ 上线前检查（复用 A5 清单）。

## 非目标

- 不改主 compose 的 dev 默认（dev 体验不变）；
- 不做 K8s/Helm（Phase 1）；
- 不动应用代码（纯部署配置）。

## 影响范围

- 新增 `deployments/docker-compose.prod.yml`、`deployments/.env.prod.example`、`deployments/PRODUCTION.md`（或 README 节）。无应用代码/schema 变更。

## 约束与风险（P 级）

- override 必须只覆盖必要键（ENVIRONMENT/DEMO/secret/CORS），不重复整份服务定义（避免 dev/prod 漂移）；
- 验证不能破坏运行中的 dev 主栈——用**隔离 project name + 偏移端口**跑 prod profile 冒烟，或只用 `compose config` 渲染 + server 二进制隔离起测硬门激活；
- prod secret 绝不落 example 明文（example 只留空位 + 生成指引）。

## 验收标准

1. `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` 渲染合法，server 显示 `ENVIRONMENT=production` + `DEMO_USER_ENABLED=false` + secret 来自 env、无 Admin123456! 弱兜底；
2. 隔离验证：prod 模式下弱/空 JWT_SECRET → server 拒启（A5 硬门激活证据）；强 secret + production → 正常启动且不 seed demo user；
3. `.env.prod.example` 无明文口令；PRODUCTION.md 上线前检查完整。
