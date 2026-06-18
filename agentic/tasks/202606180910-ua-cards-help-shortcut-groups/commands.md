# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认开始前状态 | `main` 分支干净，跟踪 `origin/main` |
| 2 | `sed -n '1,260p' .../KeyboardShortcutsHelp.tsx` | 阅读 UA 快捷键帮助源码 | 成功 |
| 3 | `sed -n '1,220p' .../CardsHelpOverlay.tsx` | 阅读本地 HelpOverlay | 成功 |
| 4 | `rg -n "helpPanel|shortcut|onboarding|helpOverlay|helpModal|kbd" ...` | 搜索本地帮助、快捷键和样式 | 成功 |
| 5 | `sed -n '1,170p' .../cardsShortcutRegistry.ts` | 阅读快捷键定义和 category 类型 | 成功 |
| 6 | `sed -n '200,245p' .../locales.ts && sed -n '584,615p' .../locales.ts` | 阅读 helpPanel locale | 成功 |
| 7 | `sed -n '3780,3895p' .../cards.module.css` | 阅读 HelpOverlay 快捷键样式 | 成功 |
| 8 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 输出 `202606180910` |
| 9 | `apply_patch` | 实现 HelpOverlay 快捷键分组、locale 文案与 CSS 样式 | 成功 |
| 10 | `npm run lint` | 前端 lint 检查 | 通过，存在仓库既有 warning |
| 11 | `npx tsc --noEmit` | TypeScript 检查 | 通过 |
| 12 | `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx` | Cards dashboard shell 回归测试 | 通过，13 个用例通过 |
| 13 | `npm run build` | 前端 production build | 通过 |
| 14 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 部署 frontend 到 3000 | 通过 |
| 15 | `docker compose -f deployments/docker-compose.yml ps frontend` | 检查 frontend 容器状态 | 运行中 |
| 16 | `curl -fsS -o /dev/null -w '%{http_code}\n' .../graph?view=cards` | 检查 Cards 路由 HTTP 状态 | 返回 `200` |
| 17 | `frontend-verify` | 打开真实 3000 Cards 页面并触发 HelpOverlay | 通过，分组标题存在，console error 为 0 |
| 18 | `view_image /tmp/ua-cards-help-shortcut-groups.png` | 人工查看 HelpOverlay 截图 | 发现长 keycap 视觉拥挤 |
| 19 | `apply_patch` | 修正 HelpOverlay keycap 宽度自适应 | 成功 |
| 20 | `npm run build` | CSS 修正后的 production build | 通过 |
| 21 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 部署 CSS 修正后的 frontend | 通过 |
| 22 | `docker compose -f deployments/docker-compose.yml ps frontend` | 检查 frontend 容器状态 | 运行中 |
| 23 | `curl -fsS -o /dev/null -w '%{http_code}\n' .../graph?view=cards` | 检查 Cards 路由 HTTP 状态 | 返回 `200` |
| 24 | `frontend-verify` | 重新验证 HelpOverlay 分组和 keycap 溢出 | 通过，10 个 keycap 无溢出，console error 为 0 |
| 25 | `view_image /tmp/ua-cards-help-shortcut-groups.png` | 人工查看最终 HelpOverlay 截图 | 视觉确认通过 |
