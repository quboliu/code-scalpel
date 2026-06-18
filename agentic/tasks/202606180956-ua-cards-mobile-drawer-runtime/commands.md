# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 输出 `202606180956` |
| 2 | `sed -n '68,96p' .../MobileDrawer.tsx` | 阅读 UA MobileDrawer 运行时逻辑 | 成功 |
| 3 | `sed -n '1,240p' .../CardsMobileDashboardShell.tsx` | 阅读本地移动端 shell | 成功 |
| 4 | `apply_patch` | 增加 drawer 打开时 Escape 关闭和 body scroll lock | 成功 |
| 5 | `npx tsc --noEmit` | TypeScript 检查 | 通过 |
| 6 | `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx` | Cards dashboard shell 回归测试 | 通过，2 个用例通过 |
| 7 | `npm run build` | 前端 production build | 通过 |
| 8 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 部署 frontend 到 3000 | 完成，BuildKit 有一行交错 `#7 ERROR: not found`，但镜像导出与容器启动成功 |
| 9 | `docker compose -f deployments/docker-compose.yml ps frontend` | 检查 frontend 容器状态 | 运行中 |
| 10 | `curl -fsS -o /dev/null -w '%{http_code}\n' .../graph?view=cards` | 检查 Cards 路由 HTTP 状态 | 返回 `200` |
| 11 | `frontend-verify` | 移动端 viewport 验证 drawer body scroll lock 和 Escape 关闭 | 通过，console error 为 0 |
