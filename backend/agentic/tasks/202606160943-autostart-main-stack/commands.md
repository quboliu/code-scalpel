| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `docker ps --format ... | rg '(:3000|:3002|:8080|:8082|codescalpel-frontend|codescalpel-server|file-region-preview)'` | 查看主服务与预览服务运行容器 | 失败退出码 1；没有匹配运行容器 |
| 2 | `curl -fsS http://127.0.0.1:8080/health` | 验证后端健康端点 | 失败；8080 连接不上 |
| 3 | `curl -I -fsS http://127.0.0.1:3000/.../graph` | 验证主前端页面 | 失败；3000 连接不上 |
| 4 | `curl -I -fsS --max-time 3 http://127.0.0.1:3002/.../graph` | 验证预览服务是否仍关闭 | 失败；3002 连接不上，符合预期 |
| 5 | `docker ps -a --format ... | rg '(codescalpel-frontend|codescalpel-server|file-region-preview)'` | 查看入口容器是否只是停止 | 失败退出码 1；入口容器不存在 |
| 6 | `docker info --format '{{.ServerVersion}} {{.Driver}}'` | 验证 Docker daemon 可用 | 成功；Docker 正常 |
| 7 | `systemctl is-enabled docker; systemctl is-active docker` | 验证 Docker 是否开机自启且当前活跃 | 成功；`enabled` / `active` |
| 8 | `docker compose -p deployments -f deployments/docker-compose.yml ps --all` | 查看 compose 主栈状态 | 成功；依赖服务已运行，`server/frontend` 缺失 |
| 9 | `rg -n 'codescalpel-frontend|codescalpel-server|restart:|docker run|3000|8080' ...` | 搜索部署配置与上一轮部署记录 | 成功；compose 中有 `restart: unless-stopped`，上一轮使用裸 `docker run` 重建入口服务 |
| 10 | `docker compose -p deployments -f deployments/docker-compose.yml config --services` | 确认 compose 文件包含 `server/frontend` 服务 | 成功 |
| 11 | `docker compose -p deployments -f deployments/docker-compose.yml ps --all server frontend` | 确认 compose 视角下入口服务容器缺失 | 成功；无入口容器 |
| 12 | `apply_patch` | 创建任务需求、现状、设计与命令记录 | 成功 |
| 13 | `whoami` / `command -v docker systemctl sudo` / `systemctl is-system-running` / `docker compose version` | 检查是否具备 systemd 方案条件 | 成功；随后用户明确不需要 systemd oneshot |
| 14 | `docker compose -p deployments -f deployments/docker-compose.yml up -d --no-build server frontend` | 用 compose 重新创建并启动主入口服务 | 成功；`server/frontend` 创建并启动，依赖服务保持运行 |
| 15 | `docker compose -p deployments -f deployments/docker-compose.yml ps server frontend` | 查看 compose 托管状态 | 成功；`frontend` 暴露 3000，`server` 暴露 8080 且 healthy |
| 16 | `docker inspect codescalpel-server codescalpel-frontend --format ...` | 验证 compose 标签与 restart policy | 成功；`project=deployments`，`service=server/frontend`，`restart=unless-stopped` |
| 17 | `docker ps --format ... | rg '(:3000|:3002|:8080|:8082|codescalpel-frontend|codescalpel-server|file-region-preview)'` | 验证当前运行容器与端口 | 成功；仅主服务 `3000/8080` 存在 |
| 18 | `curl -fsS http://127.0.0.1:8080/health` | 验证后端健康端点 | 成功；返回 healthy |
| 19 | `curl -I -fsS http://127.0.0.1:3000/.../graph` | 验证主前端图谱页面 | 成功；返回 200 |
| 20 | `curl -I -fsS --max-time 3 http://127.0.0.1:3002/.../graph` | 验证预览端口仍关闭 | 失败退出码 7；连接不上，符合预期 |
