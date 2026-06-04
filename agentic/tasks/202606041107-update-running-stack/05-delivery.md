# 05 交付总结与闭环

- Task ID: 202606041107-update-running-stack
- 日期: 2026-06-04

本次已闭环。已确认当前正在服务的 Code Scalpel stack 是 compose project `deployments`，配置文件为 `deployments/docker-compose.yml`；`codescalpel-frontend` 占用 3000，`codescalpel-server` 占用 8080。之前临时用于验证的 3002 dev server 已停止，没有保留重复前端。

部署过程中第一次前端镜像构建失败，原因是 `package.json` 仍声明 `next: ^14.2.21`，而 lock 实际锁到 Next 14.2.35；在 `node:18-alpine` / arm64 的 Docker build 中这导致 musl SWC optional package 安装不完整。已将 `package.json` 与 `package-lock.json` 的 next 声明对齐到 `^14.2.35`，未改变实际 Next 版本。对齐后二次 `docker compose -f deployments/docker-compose.yml build server frontend` 成功。

已使用 `docker compose -f deployments/docker-compose.yml up -d --no-deps server frontend` recreate 现有两个容器。当前 `codescalpel-server` health 为 healthy，`codescalpel-frontend` 继续监听 3000；`http://localhost:3000/` 返回 200。Cody 浏览器验证直接打 3000 通过，`CONSOLE_ERRORS: 0`，说明最新 Cody UI 已更新到正在服务的正式前端容器。

验证补充：`npm test` 通过 16 个 test files / 103 个 tests，`npx tsc --noEmit` 通过，`go test ./pkg/agent` 通过。遗留说明：`docker builder du` 仍显示可回收 build cache，但本次只执行保守 prune，未做更激进清理，避免影响当前构建缓存。
