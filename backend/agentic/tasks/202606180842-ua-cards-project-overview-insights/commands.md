# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 输出 `202606180842` |
| 2 | `git status --short --branch` | 确认开始前分支状态 | `main` 分支干净，跟踪 `origin/main` |
| 3 | `sed -n '1,260p' agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/ProjectOverview.tsx` | 阅读 UA 原生 Project Overview 源码 | 成功，确认 UA 原生区块组成 |
| 4 | `sed -n '1,260p' web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx` | 阅读本地 Project Overview 源码 | 失败，shell 未对含括号路径加引号 |
| 5 | `sed -n '1,280p' 'web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx'` | 重新阅读本地 Project Overview 源码 | 成功 |
| 6 | `rg -n "projectOverview|complexityForNode|nodeTypeDistribution|CardsProjectOverviewPanel|languages|frameworks|fileTypes|complexityDistribution" ...` | 搜索相关实现与文案 | 成功，定位 Project Overview、复杂度逻辑与 locale |
| 7 | `sed -n '1,240p' 'web/app/src/app/(dashboard)/codesets/[id]/graph/cards/logic/cardsVisibleGraph.ts'` | 阅读复杂度逻辑 | 失败，目录应为 `lib` 而非 `logic` |
| 8 | `sed -n '1,180p' 'web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph.ts'` | 阅读复杂度筛选实现 | 成功，确认 `complexityForNode` 可复用 |
| 9 | `sed -n '1,180p' 'web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts'` | 阅读 Cards 模型类型 | 成功，确认可从 files/symbols/nodeToSelection 推导洞察 |
| 10 | `sed -n '1,120p' .../locales.ts && sed -n '400,470p' .../locales.ts` | 阅读中英文 locale 结构 | 成功 |
| 11 | `sed -n '1660,1775p' .../cards.module.css` | 阅读 Project Overview 现有样式 | 成功 |
| 12 | `sed -n '1775,1885p' .../cards.module.css` / `sed -n '1940,2030p' .../cards.module.css` / `sed -n '3120,3175p' .../cards.module.css` | 阅读 Project Overview、列表、metric、section 样式 | 成功 |
| 13 | `cat web/app/package.json` | 确认可用前端脚本 | 成功，确认有 `lint`、`build`、`test` |
| 14 | `cat package.json` | 检查根目录是否有前端 workspace 脚本 | 失败，根目录没有 `package.json` |
| 15 | `npm run lint` | 前端 lint | 成功；存在仓库既有 warning |
| 16 | `npx tsc --noEmit` | 前端 typecheck | 失败；Project Overview 使用 Map iterator 遍历不符合当前 target；dashboard shell 测试 fixture 缺少主题新增 props |
| 17 | `sed -n '1,180p' web/app/src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx` | 阅读失败测试 fixture | 成功 |
| 18 | `rg -n "type CardsThemeConfig|CardsThemePreset|CardsAccentSwatch|activePreset|CardsDashboardShell" ...` | 定位主题类型与 helper | 成功 |
| 19 | `sed -n '1,80p' .../CardsDashboardShell.tsx` / `sed -n '1,120p' .../useCardsTheme.ts` / `sed -n '180,310p' .../useCardsTheme.ts` | 阅读 shell props 与主题 helper | 成功 |
| 20 | `npm run lint` | 修复后重新 lint | 成功；仍只有仓库既有 warning |
| 21 | `npx tsc --noEmit` | 修复后重新 typecheck | 失败；`forEach` 回调中误用 `continue` |
| 22 | `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx` | 相关单测 | 成功，2 个测试通过 |
| 23 | `npx tsc --noEmit` | 修复 `continue` 后重新 typecheck | 成功 |
| 24 | `npm run build` | 本地 Next 生产构建 | 成功；存在仓库既有 warning |
| 25 | `docker compose ps` | 检查默认 compose 上下文 | 失败，根目录没有默认 compose 文件 |
| 26 | `rg -n "3000|code-scalpel-web|web:" deployments docker-compose*.yml . -g 'docker-compose*.yml' -g 'compose*.yml'` | 搜索部署 compose 与端口 | 部分失败，未加引号的 `docker-compose*.yml` 不存在；仍定位到 `deployments/docker-compose.yml` |
| 27 | `find deployments -maxdepth 2 -type f -name '*compose*' -o -name 'docker-compose*.yml'` | 列出 compose 文件 | 成功 |
| 28 | `sed -n '630,725p' deployments/docker-compose.yml` | 阅读 frontend 服务定义 | 成功，确认 3000 对应 `frontend` 服务 |
| 29 | `docker compose -f deployments/docker-compose.yml ps` | 查看 live 栈状态 | 成功，确认 `codescalpel-frontend` 正在提供 3000 |
| 30 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重建并部署 3000 前端 | 成功；依赖链同时重建并 recreate `server` 与 `decompiler`，最终启动成功 |
| 31 | `docker compose -f deployments/docker-compose.yml ps frontend server decompiler` | 确认部署后核心服务状态 | 成功，frontend Up，server/decompiler healthy |
| 32 | `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | HTTP 冒烟 | 成功，HTTP 200 |
| 33 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 按 skill 规则读取前端验证说明 | 成功 |
| 34 | `frontend-verify withPage` | 真实浏览器验证新增 Project Overview 文案 | 成功，`文件类别`、`语言`、`复杂度分布` 均存在，`CONSOLE_ERRORS: 0`；截图 `/tmp/ua-cards-project-overview-insights.png` |
| 35 | `frontend-verify withPage` | 关闭 onboarding 后重新截图 | 成功，`CONSOLE_ERRORS: 0`；截图 `/tmp/ua-cards-project-overview-insights-uncovered.png` |
| 36 | `frontend-verify withPage` | 滚动到复杂度分布区块截图 | 成功，简单 / 中等 / 复杂三卡片存在，`CONSOLE_ERRORS: 0`；截图 `/tmp/ua-cards-project-overview-complexity.png` |
| 37 | `git status --short` / `git diff --stat` / `git diff -- ...` | 复查改动范围 | 成功，确认改动集中在 Cards Project Overview、共享复杂度、locale、样式、相关测试和任务文档 |
