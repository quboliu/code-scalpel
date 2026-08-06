# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` | 确认任务时间与工作区状态 | 成功；task-id 时间戳 `202606180056`，`main` 与 `origin/main` 对齐 |
| 2 | `sed -n ... CardsHeader.tsx` / `rg ... export` / `rg ... cards.module.css` | 阅读当前 Header、导出逻辑和样式入口 | 成功 |
| 3 | `apply_patch` | 创建任务文档 | 成功 |
| 4 | `sed -n ... cards.module.css` / `sed -n ... CardsGraphView.tsx` / `sed -n ... cardsViewUtils.ts` / `sed -n ... package.json` | 确认 Header 样式、旧导出逻辑、路径工具和可用依赖 | 成功 |
| 5 | `apply_patch` | 新增 `CardsExportMenu` 并接入 Header、GraphView、locale、CSS | 成功 |
| 6 | `apply_patch` | 优化 Nodes CSV 的 `fileId -> packageId` 映射，避免重复 `find` | 成功 |
| 7 | `git diff --check` / `npm run test -- ua-cards-model geojson-api` | 执行空白检查和现有测试 | 成功；2 个测试文件、2 个测试用例通过 |
| 8 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功；仅有仓库既有 lint warning |
| 9 | `docker compose -f deployments/docker-compose.yml build frontend` | 重建 frontend 镜像 | 成功；npm engine/audit warning 为既有依赖状态 |
| 10 | `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` / `docker compose ... ps frontend` / `curl -I ...view=cards` | 重启 3000 frontend 并检查 HTTP | 首次紧跟重启 curl 返回 connection reset；等待后重试成功，HTTP 200 |
| 11 | `apply_patch` | 为三项导出按钮补稳定 `data-testid` | 成功 |
| 12 | `git diff --check` / `npm run test -- ua-cards-model geojson-api` / `NEXT_TELEMETRY_DISABLED=1 npm run build` | 对最终补丁重新执行检查、测试和构建 | 成功 |
| 13 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose ... up -d --no-deps frontend` | 重新部署包含测试钩子的最终前端镜像 | 成功；紧跟重启的 curl 因服务未 ready 失败，单独重试成功 |
| 14 | `node - <<'NODE'` + `frontend-verify` | 真实浏览器验证导出菜单、Escape 关闭和 Nodes CSV 下载 | 成功；CSV 1,719,022 bytes，6869 行，console error 为 0 |
| 15 | `node - <<'NODE'` + `frontend-verify` | 真实浏览器截图导出菜单打开态 | 成功；菜单几何 `282x212`，console error 为 0 |
| 16 | `node - <<'NODE'` + `frontend-verify` | 真实浏览器验证 Cards 切回 Map | 成功；URL 回到 `/graph`，画布存在，console error 为 0 |
| 17 | `apply_patch` | 补齐验证与交付文档 | 成功 |
| 18 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 最终提交前检查 | 成功；工作区仅包含本任务改动 |
| 19 | `apply_patch` | 补充最终提交前检查命令记录 | 成功 |
| 20 | `git add ... && git diff --cached --check && git commit ... && git push` | 暂存、提交并推送本轮功能 | 成功 |
