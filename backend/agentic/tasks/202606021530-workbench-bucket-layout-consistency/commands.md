# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git branch --show-current` / `git status` | 确认 worktree 分支与状态 | 成功 |
| 2 | Read DocWorkbenchShell.tsx / workbench/layout.tsx / DrawShell.tsx / doc/page.tsx | 现状分析 | 成功 |
| 3 | `grep DrawShell ResizableShell` / `find workbench/*` | 定位 draw 基准外壳 | 成功 |
| 4 | `curl -s -X POST .../auth/login`（凭证只走 shell） | 取 admin token 供 puppeteer 登录 | 成功 |
| 5 | `node .tmp/bucket-layout-diag.mjs`（puppeteer-core，只读） | 量 doc/draw MyBucket box + 祖先链 | 成功，确认根因在 dashboard main 路由分支 |
| 6 | `grep "max-w-\[1440px\]"` → immersive-mode.tsx | 定位 main class 来源 | 成功 |
| 7 | Edit immersive-mode.tsx / DocWorkbenchShell.tsx / doc/page.tsx | 实施 | 成功 |
| 8 | `grep 100vh\|h-[calc\|3.5rem web/app/src/components/doc-workbench/` | 核对无视口硬编码残留 | 空（通过） |
| 9 | `git commit` | 提交到 fix 分支 | 成功 |

注：`.tmp/bucket-layout-diag.mjs` 为临时只读诊断脚本，使用主仓 scripts/node_modules 的 puppeteer-core + /usr/bin/chromium，未碰 docker stack。
