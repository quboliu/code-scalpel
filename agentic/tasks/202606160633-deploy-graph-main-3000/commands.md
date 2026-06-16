| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `docker ps --format ... | rg '(:3000|:3002|codescalpel-frontend|codescalpel-server|file-region-preview)'` | 查看当前主服务与预览服务容器状态 | 成功；3002/8082 预览仍在，3000/8080 主服务仍在 |
| 2 | `curl -I -fsS http://127.0.0.1:3000/.../graph` / `curl -I -fsS http://127.0.0.1:3002/.../graph` | 检查 3000 与 3002 页面状态 | 成功；两者均 200 |
| 3 | `git status --short --branch && git log --oneline -3 --decorate` | 确认当前 main 状态 | 成功；`main...origin/main`，最新为 `9e80bc07` |
| 4 | `docker inspect codescalpel-server ...` / `docker inspect codescalpel-frontend ...` | 读取主服务容器 env/mount/network 配置 | 成功 |
| 5 | `date +%Y%m%d%H%M` | 生成任务 id | 成功；`202606160633` |
| 6 | `git status --short --branch` | 创建任务文档前确认主 worktree 状态 | 成功；干净 |
| 7 | `apply_patch` | 创建部署任务需求与命令日志 | 成功 |
| 8 | `docker rm -f codescalpel-frontend-file-region-preview codescalpel-server-file-region-preview` | 清理 `3002/8082` 预览容器 | 成功 |
| 9 | `docker build -f deployments/docker/Dockerfile.server -t code-scalpel-server:latest .` | 从当前 `main` 构建 server latest 镜像 | 成功 |
| 10 | `docker build -f web/app/Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1 -t code-scalpel:latest web/app` | 从当前 `main` 构建 frontend latest 镜像 | 成功；有既有 Node engine/audit/lint warnings，无阻断错误 |
| 11 | `docker rm -f codescalpel-frontend codescalpel-server` | 移除旧 `3000/8080` 主服务容器 | 成功 |
| 12 | `docker run -d --name codescalpel-server ... code-scalpel-server:latest` | 使用新 server latest 镜像启动主后端 | 成功 |
| 13 | `docker network connect --alias server deployments_render-internal codescalpel-server` | 将主后端接入 render 内部网络 | 成功 |
| 14 | `docker run -d --name codescalpel-frontend ... code-scalpel:latest` | 使用新 frontend latest 镜像启动主前端 | 成功 |
| 15 | `docker ps --format ... | rg '(:3000|:3002|:8080|:8082|codescalpel-frontend|codescalpel-server|file-region-preview)'` | 验证主服务容器运行且预览容器不存在 | 成功；仅 `3000/8080` 主服务存在 |
| 16 | `curl -fsS http://127.0.0.1:8080/health` | 验证主后端健康检查 | 成功 |
| 17 | `curl -I -fsS http://127.0.0.1:3000/.../graph` / `curl -I -fsS --max-time 3 http://127.0.0.1:3002/.../graph` | 验证 3000 页面可访问且 3002 已关闭 | 成功；3000 返回 200，3002 连接失败 |
| 18 | `CS_BASE_URL=http://127.0.0.1:3000 CS_API_URL=http://127.0.0.1:8080/api/v1 ... node agentic/tasks/202606160552-symbol-core-reveal-zoom/verify-symbol-core.cjs` | 对 3000/8080 做真实浏览器图谱冒烟 | 成功；`symbol-core` 合同、单调查询、点击信息框、console error 0 均通过 |
