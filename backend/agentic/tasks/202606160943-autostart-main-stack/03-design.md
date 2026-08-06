# 方案设计

## 候选方案

### 方案一：继续裸 `docker run`，补 `--restart unless-stopped`

可以让裸容器随 Docker daemon 重启，但仍然绕开 compose project，后续 compose 命令、依赖关系、网络、健康检查和团队约定都容易分叉。

### 方案二：用 `docker compose up -d --no-build server frontend`

重新创建入口服务，使用现有镜像与仓库 `deployments/docker-compose.yml` 中的正式配置，让容器重新归属 `deployments` compose project，并继承 `restart: unless-stopped`。

### 方案三：新增 systemd unit，每次开机执行 compose up

能覆盖“容器被删除后仍自动重建”的场景，但属于新增主机级配置，风险和维护面更大。本次证据显示 Docker 自启链路和依赖容器 restart policy 已足够，缺的是入口容器回归 compose 托管。

用户已明确本次不需要 systemd oneshot，因此此方案不实施。

## 最终方案

采用方案二：只对 `server/frontend` 执行 `docker compose -p deployments -f deployments/docker-compose.yml up -d --no-build server frontend`。

本次“彻底修复”的边界定义为：入口服务恢复为 `deployments` compose project 托管，并继承 `restart: unless-stopped`。后续主服务部署也必须走 compose，避免再用裸 `docker run` 造成生命周期分叉。

## 实施步骤

1. 记录诊断证据。
2. 用 compose 创建并启动 `server/frontend`。
3. 检查容器 label 与 restart policy。
4. 验证 `8080/health` 与 `3000` 图谱页面。
5. 确认 `3002` 没有恢复。

## 回滚方案

如入口服务启动失败，可执行：

```bash
docker compose -p deployments -f deployments/docker-compose.yml stop server frontend
```

该操作不会删除数据库、Neo4j、MinIO 或其他数据卷。

## 验证方案

1. `docker compose ps server frontend`
2. `docker inspect` 检查 `com.docker.compose.project=deployments` 与 `RestartPolicy.Name=unless-stopped`
3. `curl -fsS http://127.0.0.1:8080/health`
4. `curl -I -fsS http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
5. `curl -I -fsS --max-time 3 http://127.0.0.1:3002/...` 应连接失败
