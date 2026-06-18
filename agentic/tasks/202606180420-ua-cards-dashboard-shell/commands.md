# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... improve-codebase-architecture/SKILL.md` | 读取架构重构 skill | 成功 |
| 2 | `sed -n ... LANGUAGE.md` | 读取架构术语约束 | 成功 |
| 3 | `sed -n ... CONTEXT.md` | 读取领域上下文，确认 Graph View Variant / View Projection / RelationshipPath 等术语 | 成功 |
| 4 | `ls docs/adr && sed -n ... 0026-graph-view-variant-contract.md ...` | 尝试读取相关 ADR | 失败，文件名猜错；实际 ADR 为 `0027-graph-view-variants-same-route.md` |
| 5 | `sed -n ... docs/adr/0023...0024...0027...0026...` | 读取图谱地图、统一路网、视图变体、包岛相关 ADR | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成 task-id | 成功，`202606180420` |
| 7 | `wc -l CardsGraphView.tsx CardsHeader.tsx CardsGraphCanvas.tsx CardsSidebar.tsx` | 量化当前 Cards 主模块规模 | 成功，`CardsGraphView.tsx` 601 行 |
| 8 | `rg -n "useState|useMemo|..." CardsGraphView.tsx` | 定位主文件状态、派生和 JSX 编排热点 | 成功 |
| 9 | `find .../graph/cards -maxdepth 3 -type f` | 盘点 Cards 当前模块结构 | 成功 |
| 10 | `sed -n ... CardsGraphView.tsx` | 阅读主文件关键路径 | 成功 |
| 11 | `sed -n ... useCardsKeyboardShortcuts.ts useCardsTheme.ts CardsHeader.tsx cards.module.css` | 阅读 chrome 状态、快捷键、header 和布局样式 | 成功 |
| 12 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 13 | `apply_patch` | 新增 `CardsDashboardShell` 与 `useCardsDashboardChrome` | 成功 |
| 14 | `apply_patch` | 将 `CardsGraphView` 接入 dashboard shell 和 chrome hook | 成功 |
| 15 | `sed -n ... CardsGraphView.tsx` / `git diff -- ...` | 局部检查 slot 改造后的 JSX 和 diff | 成功 |
| 16 | `apply_patch` | 新增 `ua-cards-dashboard-shell.test.tsx` | 成功 |
| 17 | `git diff --check && cd web/app && npm run test -- ua-cards-dashboard-shell ua-cards-layer-legend ua-cards-model geojson-api` | 静态检查和目标测试 | 成功，4 个测试文件、8 个测试通过 |
| 18 | `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build` | 首次生产构建 | 成功，但发现本切片新增 `setExportMenuOpen` hook dependency warning |
| 19 | `apply_patch` | 修复 `CardsGraphView` command actions 的 `setExportMenuOpen` 依赖，并整理 slot 缩进 | 成功 |
| 20 | `git diff --check && cd web/app && npm run test -- ua-cards-dashboard-shell ua-cards-layer-legend ua-cards-model geojson-api && NEXT_TELEMETRY_DISABLED=1 npm run build` | 复跑静态检查、目标测试和生产构建 | 成功；仅剩仓库既有 warning |
| 21 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend && sleep 5 && docker compose -f deployments/docker-compose.yml ps frontend && curl -I ...view=cards` | 部署 frontend 到 3000 并检查 HTTP | 成功，frontend 为 Up，返回 `HTTP/1.1 200 OK` |
| 22 | `frontend-verify` Puppeteer harness | 首次真实浏览器验证 Cards shell 和工具入口 | 失败，脚本在 `page.evaluate` 箭头函数里误用 `arguments` |
| 23 | `rg -n "data-testid=..." ...` / `sed -n ... CardsCommandPalette...` | 核对真实 DOM testid 和组件结构 | 成功 |
| 24 | `frontend-verify` Puppeteer harness | 修正脚本后真实浏览器验证 Cards shell、命令、帮助、导出、路径、主题、代码查看、Map 切换 | 成功，console error 为 0，截图 `/tmp/ua-cards-dashboard-shell.png` |
| 25 | `view_image /tmp/ua-cards-dashboard-shell.png` | 查看浏览器验证截图 | 成功 |
| 26 | `wc -l CardsGraphView.tsx CardsDashboardShell.tsx useCardsDashboardChrome.ts` | 量化改造后模块规模 | 成功，主文件 615 行，shell 44 行，chrome hook 28 行 |
| 27 | `apply_patch` | 更新 UA parity matrix、验证记录、交付总结和命令记录 | 成功 |
| 28 | `git diff --check` | 最终提交前检查补丁格式 | 成功 |
| 29 | `git status --short --branch` | 最终提交前确认分支和改动范围 | 成功，位于 `main...origin/main`，只有本切片相关改动 |
| 30 | `git diff --stat && git diff --name-only` | 查看已跟踪文件 diff 摘要 | 成功；未跟踪新增文件将在提交时显式 add |
| 31 | `git diff --check && git add ... && git commit -m ... && git push` | 提交并推送本切片 | commit 成功，`ac68ceb5`；push 失败，远端连接被关闭 |
| 32 | `git add commands.md && git commit --amend --no-edit && git push` | 补记首次 push 失败并 amend 后重推 | amend 成功为 `1225b4aa`；push 仍失败，远端连接被关闭 |
| 33 | `git status --short --branch && git log -1 --oneline --decorate && git remote -v` | 检查本地分支、最新 commit 和 remote | 成功，本地 `main` ahead 1，remote 为 `git@github.com:quboliu/code-scalpel.git` |
| 34 | `ssh -T -o BatchMode=yes -o ConnectTimeout=15 git@github.com` | 验证 GitHub SSH 鉴权 | 成功，GitHub 返回已认证 |
| 35 | `GIT_TRACE=1 GIT_SSH_COMMAND='ssh -vvv ...' git ls-remote --heads origin main` | 诊断远端读取方向连通性 | 成功，远端 `main` 仍为上一轮 `c05156e0` |
| 36 | `GIT_TRACE=1 git push origin main` | 显式推送当前 `main` 到 origin | 成功，远端 `main` 更新为 `1225b4aa` |
