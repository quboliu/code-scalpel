# 修改说明

## 改了什么

为 docker-compose.yml 中的三个基础设施服务（postgres、neo4j、minio）添加 `restart: unless-stopped` 策略。

## 为什么这么改

这三个服务原本缺少 restart 策略，系统重启后不会自动恢复，导致依赖它们的应用服务（server、workers）持续连接失败，用户无法登录。

## 改动了哪些文件

| 文件 | 变更 |
|------|------|
| `deployments/docker-compose.yml` | postgres 服务添加 `restart: unless-stopped`（第 21 行后） |
| `deployments/docker-compose.yml` | neo4j 服务添加 `restart: unless-stopped`（第 43 行后） |
| `deployments/docker-compose.yml` | minio 服务添加 `restart: unless-stopped`（第 63 行后） |

## 配置变更

- 仅 Docker Compose 配置变更，无接口、数据库、代码变更

## 回滚预案

删除三行 `restart: unless-stopped`，执行 `docker compose up -d`。

## 已知限制

- Docker daemon 重启时不保证服务启动顺序。应用服务可能短暂失败后通过自身的 restart 机制自动恢复（通常 30-60 秒内）。
