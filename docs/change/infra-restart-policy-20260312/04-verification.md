# 部署与验证

## 构建/编译检查

不涉及代码编译，仅修改 docker-compose.yml 配置。

## 部署步骤

1. 修改 `deployments/docker-compose.yml`，为 postgres、neo4j、minio 添加 `restart: unless-stopped`
2. 执行 `docker compose -f deployments/docker-compose.yml up -d`，触发配置变更容器重建

## 验证结果

### 1. 服务状态验证

修改后所有 11 个服务均正常运行，基础设施服务 healthcheck 通过：

- postgres: `Up (healthy)`
- neo4j: `Up (healthy)`
- minio: `Up (healthy)`
- server: `Up`
- worker / worker-java / worker-rust: `Up`
- generation-worker: `Up`
- frontend: `Up`
- prometheus / grafana: `Up`

### 2. 登录功能验证

```
curl -X POST http://localhost:8080/api/v1/auth/login
→ 返回 token + user 信息，登录成功
```

### 3. 重启恢复验证

- `docker compose up -d` 后基础设施服务自动 recreate 并恢复 healthy 状态
- 应用服务通过已有 restart 机制自动重连，无需手动干预
- `unless-stopped` 策略在 Docker daemon 重启时自动恢复容器，手动 `docker stop` 时尊重停止意图

## 已知限制

- `docker stop` 后不会自动重启（`unless-stopped` 的设计行为，非 bug）
- Docker daemon 重启时不保证启动顺序，应用服务可能短暂连接失败后通过 restart 机制自动恢复
