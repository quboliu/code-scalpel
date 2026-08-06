# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && date +%Y%m%d%H%M` | 确认上一切片已推送且生成新 task-id | 成功，`main...origin/main`，`202606180503` |
| 2 | `rg -n "ExportMenu|exportMenu|..." .../graph/cards` | 定位 Cards 当前导出实现 | 成功 |
| 3 | `find ... Understand-Anything ... Export` | 定位 UA ExportMenu 源码 | 成功 |
| 4 | `rg -n "export|download|png|svg|json" ...Understand-Anything...` | 搜索 UA 导出相关实现和文案 | 成功 |
| 5 | `sed -n ... ExportMenu.tsx` | 阅读 UA 和 Cards ExportMenu 实现 | 成功 |
| 6 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 7 | `apply_patch` | 新增 `cardsExportPayloads.ts` | 成功 |
| 8 | `apply_patch` | 改造 `CardsExportMenu` 接入 PNG/SVG/current JSON 导出 | 成功 |
| 9 | `apply_patch` | 补齐导出菜单中英文文案 | 成功 |
| 10 | `apply_patch` | 新增 `ua-cards-export-menu.test.ts` | 成功 |
| 11 | `git diff --check && cd web/app && npm run test -- ua-cards-export-menu ua-cards-command-registry ua-cards-shortcut-registry` | 静态检查和相关单测 | 成功，3 个测试文件、12 个测试通过 |
| 12 | `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功 |
| 13 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend && ... curl -I ...` | 构建部署 frontend 到 3000 并检查 HTTP | 成功，3000 返回 200 |
| 14 | `node - <<'EOF' ... frontend-verify ...` | 真实浏览器验证导出菜单和 Blob 内容 | 首次失败，Puppeteer 鼠标点击未命中 Export 按钮 |
| 15 | `node - <<'EOF' ... frontend-verify debug ...` | 量 Export 按钮位置并用 DOM click 验证菜单 | 成功，确认组件事件正常 |
| 16 | `node - <<'EOF' ... frontend-verify ...` | 复跑真实浏览器验证导出项与 JSON/SVG Blob | 成功，console error 0 |
| 17 | `sed -n ... useCardsOnboarding.ts` | 检查 onboarding localStorage key | 成功，正确 key 为 `ua-cards-onboarding-dismissed` |
| 18 | `node - <<'EOF' ... frontend-verify screenshot ...` | 使用正确 onboarding key 截取干净导出菜单图 | 成功，截图 `/tmp/ua-cards-export-menu-clean.png` |
