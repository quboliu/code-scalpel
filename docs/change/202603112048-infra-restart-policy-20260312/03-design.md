# 方案设计

## 候选方案

### 方案 A：为基础设施服务添加 `restart: unless-stopped`

- 与现有应用服务保持一致
- Docker daemon 重启后自动拉起
- 应用服务通过已有的 restart 机制自动重连

### 方案 B：使用 `restart: always`

- 即使手动 `docker stop` 也会重启
- 运维不便，手动停止后还会自动拉起

## 最终方案

采用方案 A：`restart: unless-stopped`

**理由**：与现有应用服务策略一致，系统重启后自动恢复，手动停止时不会意外重启。

## 变更点清单

| 文件 | 变更 |
|------|------|
| `deployments/docker-compose.yml` | postgres 服务添加 `restart: unless-stopped` |
| `deployments/docker-compose.yml` | neo4j 服务添加 `restart: unless-stopped` |
| `deployments/docker-compose.yml` | minio 服务添加 `restart: unless-stopped` |

## 兼容性影响

无。仅添加配置，不改变运行时行为。

## 回滚方案

删除三行 `restart: unless-stopped` 配置，执行 `docker compose up -d`。

## 验证方案

1. 修改后 `docker compose up -d` 确认所有服务正常
2. `docker stop` 基础设施服务 → 确认它们自动重启 → 确认应用服务恢复连接
3. 验证登录 API 返回 token
