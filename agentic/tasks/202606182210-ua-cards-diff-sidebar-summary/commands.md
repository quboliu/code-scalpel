# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... CardsSidebar.tsx / CardsInfoPanels.tsx / CardsProjectOverviewPanel.tsx` | 分析右侧面板接入点 | 成功 |
| 2 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，生成 `202606182210` |
| 3 | `mkdir -p agentic/tasks/202606182210-ua-cards-diff-sidebar-summary` | 创建任务目录 | 成功 |
| 4 | `npm run test -- ua-cards-diff-summary-panel.test.tsx` | 运行 Diff 摘要组件测试 | 通过，2 个用例 |
| 5 | `npx tsc --noEmit` | 类型检查 | 首次与 build 并行导致 `.next/types` 缺失；单独重跑后通过 |
| 6 | `npm run lint` | 前端 lint | 通过，仅有仓库既有 warning |
| 7 | `npm run build` | 前端生产构建 | 通过 |
| 8 | `scripts/deploy-frontend-cached.sh` | 使用依赖缓存部署前端到 3000 | 通过 |
| 9 | `node <<'NODE' ... frontend-verify ... ua-cards-diff-summary` | 真实浏览器验证右侧 Diff 摘要 | 通过，摘要卡在首屏，console error 0 |
| 10 | `view_image /tmp/ua-cards-diff-sidebar-summary.png` | 检查真实浏览器截图 | 成功 |
