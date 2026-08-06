# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认当前分支与工作区 | 成功；位于 main，仅有既有无关脏文档 |
| 2 | `sed -n ... MobileLayout.tsx / MobileBottomNav.tsx / CardsMobileDashboardShell.tsx / CardsMobileControls.tsx` | 对比 UA 与 Cards 移动端实现 | 成功；确认产品 UI 已有移动端壳与抽屉 |
| 3 | `sed -n ... scripts/verify-ua-cards-parity.cjs` | 阅读现有 live smoke | 成功；确认只有桌面检查路径 |
| 4 | `mkdir -p agentic/tasks/202606191236-ua-cards-mobile-live-smoke` | 创建任务目录 | 成功 |
| 5 | `apply_patch` | 创建任务文档 | 成功 |
| 6 | `apply_patch` | 为 live smoke 增加 viewport profile 分支和移动端检查 | 成功 |
| 7 | `node --check scripts/verify-ua-cards-parity.cjs` | 检查脚本语法 | 成功 |
| 8 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=... CS_CODESET_ID=... node scripts/verify-ua-cards-parity.cjs` | 跑桌面 live smoke 回归 | 成功；profile `desktop`，console errors 0 |
| 9 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=... CS_CODESET_ID=... CS_VIEWPORT=390x844 node scripts/verify-ua-cards-parity.cjs` | 跑移动端 live smoke | 成功；profile `mobile`，console errors 0 |
| 10 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=... CS_VIEWPORT=390x844 node .agents/skills/frontend-verify/verify.cjs shot ...` | 截图验证移动端真实页面 | 成功；截图保存到 `/tmp/ua-cards-mobile-live.png`，console errors 0 |
| 11 | `view_image /tmp/ua-cards-mobile-live.png` | 人工查看移动端截图 | 成功；页面正常进入 Cards 移动壳 |
| 12 | `git status --short --branch` | 提交前确认工作区 | 成功；仅本任务文件与既有无关脏文档并存 |
| 13 | `git diff --stat scripts/verify-ua-cards-parity.cjs agentic/tasks/202606191236-ua-cards-mobile-live-smoke` | 检查本任务 diff 范围 | 成功；脚本与 task 目录符合预期 |
| 14 | `git add scripts/verify-ua-cards-parity.cjs agentic/tasks/202606191236-ua-cards-mobile-live-smoke` | 仅暂存本任务文件 | 成功；未暂存既有无关脏文档 |
| 15 | `git commit -m "test(cards): 增加 UA 移动端真实冒烟" ...` | 提交移动端 smoke | 成功；生成提交 `b3110354` |
| 16 | `git push origin main` | 推送到远端 main | 成功；`a77606b5..b3110354` |
