# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` | 确认任务时间与工作区状态 | 成功；task-id 时间戳 `202606180109`，`main` 与 `origin/main` 对齐 |
| 2 | `sed -n ... useCardsKeyboardShortcuts.ts` / `sed -n ... CardsOnboardingOverlay.tsx` / `rg ... help` | 阅读现有快捷键、onboarding 和帮助入口 | 成功 |
| 3 | `apply_patch` | 创建任务文档 | 成功 |
| 4 | `apply_patch` | 新增 `CardsHelpOverlay`，接入 GraphView、快捷键、locale 和 CSS | 成功 |
| 5 | `apply_patch` | 补充 Help footer 按钮样式 | 成功 |
| 6 | `git diff --check` / `npm run test -- ua-cards-model geojson-api` | 执行空白检查和现有测试 | 成功；2 个测试文件、2 个测试用例通过 |
| 7 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功；仅有仓库既有 lint warning |
| 8 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose ... up -d --no-deps frontend` | 重建并重启 frontend | 成功；BuildKit 输出一条缓存阶段噪声，最终镜像 built 且容器 started |
| 9 | `sleep 5 && docker compose ... ps frontend && curl -I ...view=cards` | 确认 3000 frontend 服务状态 | 成功；容器 Up，HTTP 200 |
| 10 | `node - <<'NODE'` + `frontend-verify` | 真实浏览器验证 Help 按钮、Escape、输入框保护、`?` 快捷键和启动导览 | 成功；console error 为 0 |
| 11 | `view_image` | 查看 Help overlay 截图 | 成功；视觉无明显错位 |
| 12 | `node - <<'NODE'` + `frontend-verify` | 真实浏览器验证 Cards 切回 Map | 成功；URL 回到 `/graph`，画布存在，console error 为 0 |
| 13 | `apply_patch` | 补齐验证与交付文档 | 成功 |
| 14 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 最终提交前检查 | 成功；工作区仅包含本任务改动 |
| 15 | `apply_patch` | 补充最终提交前检查命令记录 | 成功 |
| 16 | `git add ... && git diff --cached --check && git commit ... && git push` | 暂存、提交并推送本轮功能 | 成功 |
