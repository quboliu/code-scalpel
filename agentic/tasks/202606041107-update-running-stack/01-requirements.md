# 01 需求分析

- Task ID: 202606041107-update-running-stack
- 需求标题: 更新当前运行的 Code Scalpel 容器到最新代码
- 日期: 2026-06-04
- 负责人: Codex

用户要求先搞清楚当前正在服务的基于 Code Scalpel 的容器与 compose project，再把最新代码版本更新到现有服务上，不再启动重复的临时服务。目标是确认 3000/8080 对应的正式服务，基于当前 `main` 最新提交定向 rebuild/recreate 现有 `server` 与 `frontend` 容器，并完成症状级验证。非目标：不重建数据库、MinIO、Neo4j 等状态服务，不创建新 compose project，不修改部署脚本或生产配置。

验收标准：`docker compose ls` 只显示现有 `deployments` project；`codescalpel-frontend` 继续服务 3000，`codescalpel-server` 继续服务 8080 且健康；服务容器创建时间更新；`http://localhost:3000` 可访问；Cody 最新 UI 行为在 3000 上通过浏览器验证。
