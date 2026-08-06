# 验证记录

## Compose 托管验证

执行：

```bash
docker compose -p deployments -f deployments/docker-compose.yml ps server frontend
```

结果：

```text
codescalpel-frontend -> 3000
codescalpel-server   -> 8080, healthy
```

执行：

```bash
docker inspect codescalpel-server codescalpel-frontend --format ...
```

结果：

```text
/codescalpel-server project=deployments service=server restart=unless-stopped status=running health=healthy
/codescalpel-frontend project=deployments service=frontend restart=unless-stopped status=running health=none
```

## HTTP 验证

后端健康检查：

```bash
curl -fsS http://127.0.0.1:8080/health
```

返回：

```json
{"service":"code-scalpel-api","status":"healthy"}
```

主前端图谱页面：

```bash
curl -I -fsS http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

返回 `HTTP/1.1 200 OK`。

预览端口：

```bash
curl -I -fsS --max-time 3 http://127.0.0.1:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

连接失败，符合预期，说明 `3002` 预览服务没有被恢复。

## 结论

主入口服务已恢复为 compose 托管，具备 Docker daemon 启动后按 `restart: unless-stopped` 恢复的条件。
