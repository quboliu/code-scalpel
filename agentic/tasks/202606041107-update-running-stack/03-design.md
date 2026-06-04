# 03 方案设计

- Task ID: 202606041107-update-running-stack
- 日期: 2026-06-04

采用定向更新现有 compose project 的方案：

1. 使用 `docker compose -f deployments/docker-compose.yml build server frontend` 基于当前工作区最新代码重建现有镜像标签 `code-scalpel-server:latest` 与 `code-scalpel:latest`。
2. 使用 `docker compose -f deployments/docker-compose.yml up -d --no-deps server frontend` 只 recreate 现有 `codescalpel-server` 与 `codescalpel-frontend` 容器，避免重复启动或重建状态服务。
3. 验证 `docker compose ls` 仍只有 `deployments` project；`docker ps` 中 3000/8080 仍由同名容器服务；server health 为 healthy；前端 3000 返回 200。
4. 使用真实 3000 端口运行 Cody 浏览器验证脚本，确认最新 UI 进入正在服务的容器，而不是临时 dev server。

实施中发现第一次前端镜像 build 失败：`node:18-alpine` 下 Next 14.2.35 未加载到 arm64 musl SWC。复现后确认 `package-lock.json` 已锁到 `next` 14.2.35，但 `package.json` 仍声明 `^14.2.21`，Docker `npm ci` 首次只安装 1320 个包并遗漏 musl optional package。最小修复是把 `package.json` / `package-lock.json` 中 `next` 声明对齐到 `^14.2.35`，不升级实际锁定版本、不改 Dockerfile、不引入新服务。对齐后 Docker `npm ci` 安装 1321 个包，`next build` 通过。

回滚方案：若更新后 3000 不可用或 8080 不健康，优先查看 `docker compose logs server frontend`；必要时可用上一次本地镜像 ID 重新 tag 并 recreate，或回退到上一个 git commit 后 rebuild `server frontend`。
