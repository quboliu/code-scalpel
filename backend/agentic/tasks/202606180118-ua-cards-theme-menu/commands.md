# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` | 确认任务时间与工作区状态 | 成功；task-id 时间戳 `202606180118`，`main` 与 `origin/main` 对齐 |
| 2 | `rg ... ua-cards-alt-theme/theme` / `sed -n ... CardsGraphView.tsx CardsHeader.tsx cards.module.css` | 阅读现有主题按钮、toggle 和 CSS | 成功；确认 `ua-cards-alt-theme` 没有 CSS 使用 |
| 3 | `apply_patch` | 创建任务文档 | 成功 |
| 4 | `apply_patch` | 尝试一次性新增主题 hook、菜单、接线、locale 和 CSS | 失败；`CardsGraphView.tsx` 上下文不匹配，未落代码 |
| 5 | `sed -n ... CardsHeader.tsx CardsGraphView.tsx` | 读取实际上下文以拆分 patch | 成功 |
| 6 | `apply_patch` | 新增 `useCardsTheme` 和 `CardsThemeMenu` | 成功 |
| 7 | `apply_patch` | 修改 `CardsHeader` 主题菜单接线 | 成功 |
| 8 | `apply_patch` | 修改 `CardsGraphView`，root 增加 `data-theme` 并接入 theme state | 成功 |
| 9 | `apply_patch` | 增加主题菜单中英文文案 | 成功 |
| 10 | `apply_patch` | 增加 light/contrast CSS 变量和主题菜单样式 | 成功 |
| 11 | `git diff --check` / `npm run test -- ua-cards-model geojson-api` | 执行空白检查和现有测试 | 成功；2 个测试文件、2 个测试用例通过 |
| 12 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功；仅有仓库既有 lint warning |
| 13 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose ... up -d --no-deps frontend && ... curl -I ...view=cards` | 重建、部署并检查 3000 Cards 页面 | 成功；HTTP 200 |
| 14 | `node - <<'NODE'` + `frontend-verify` | 真实浏览器验证主题菜单、浅色、reload 持久化和对比主题 | 成功；console error 为 0 |
| 15 | `view_image` | 查看高对比主题截图 | 成功；可读性正常 |
| 16 | `node - <<'NODE'` + `frontend-verify` | 真实浏览器验证 Cards 切回 Map | 成功；URL 回到 `/graph`，画布存在，console error 为 0 |
| 17 | `apply_patch` | 补齐验证与交付文档 | 成功 |
| 18 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 最终提交前检查 | 成功；工作区仅包含本任务改动 |
| 19 | `apply_patch` | 补充最终提交前检查命令记录 | 成功 |
| 20 | `git add ... && git diff --cached --check && git commit ... && git push` | 暂存、提交并推送本轮功能 | 成功 |
