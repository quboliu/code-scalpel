# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，生成 `202606182202` |
| 2 | `sed -n ... CardsExportMenu.tsx / CardsHeader.tsx / cardsExportPayloads.ts / locales.ts` | 分析导出菜单和 locale 接入点 | 成功 |
| 3 | `mkdir -p agentic/tasks/202606182202-ua-cards-diff-analysis-export` | 创建任务目录 | 成功 |
| 4 | `npm run test -- ua-cards-diff-overlay.test.ts` | 运行 Diff Overlay / Diff Analysis 单测 | 通过，5 个用例 |
| 5 | `npx tsc --noEmit` | 类型检查 | 通过 |
| 6 | `npm run lint` | 前端 lint | 通过，仅有仓库既有 warning |
| 7 | `npm run build` | 前端生产构建 | 通过 |
| 8 | `scripts/deploy-frontend-cached.sh` | 使用依赖缓存部署前端到 3000 | 通过，复用 deps 镜像 |
| 9 | `node <<'NODE' ... frontend-verify ... export menu` | 真实浏览器验证 Diff Markdown 导出项 | 通过，菜单项可见，console error 0 |
| 10 | `view_image /tmp/ua-cards-diff-analysis-export-menu.png` | 检查真实浏览器截图 | 成功 |
