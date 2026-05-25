# 现状分析

## 当前 restart 策略配置

| 服务 | restart 策略 | 类型 |
|------|-------------|------|
| postgres | **无** | 基础设施 |
| neo4j | **无** | 基础设施 |
| minio | **无** | 基础设施 |
| minio-init | `restart: "no"` | 初始化（正确） |
| server | `restart: unless-stopped` | 应用 |
| worker | `restart: unless-stopped` | 应用 |
| worker-java-runtime | `restart: unless-stopped` | 应用 |
| worker-rust-runtime | `restart: unless-stopped` | 应用 |
| generation-worker | `restart: unless-stopped` | 应用 |
| frontend | `restart: unless-stopped` | 应用 |
| prometheus | `restart: unless-stopped` | 可观测 |
| grafana | `restart: unless-stopped` | 可观测 |

## 问题链

1. 系统重启 → Docker daemon 重启
2. postgres/neo4j/minio 无 restart 策略 → 保持 Exited(255) 状态
3. server/workers 有 restart 策略 → 不断重启，但 DNS 解析 `postgres` 失败
4. 用户看到容器都在（Restarting 也算 running），但 API 无法响应登录请求

## 关键代码路径

- `internal/database/postgres.go:24` — 数据库连接初始化，连接失败直接退出
- server 进程退出后由 Docker restart 策略重新拉起，形成重启循环

## 已知问题

- 应用服务的 `depends_on: condition: service_healthy` 仅在 `docker compose up` 时生效
- Docker daemon 重启容器时不遵循 `depends_on` 顺序
- 现有应用服务的 restart 机制（进程退出 → Docker 重拉）可以容忍基础设施短暂不可用
