# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` / `git worktree list` / `ls -1 ../` | 确认主分支状态、既有 worktree 与父目录 | 成功；主分支与 origin/main 对齐，存在 4 个历史脏文件 |
| 2 | `git fetch --prune origin main` | 同步远端 main | 成功 |
| 3 | `git worktree add ...ua-knowledge-panel...` | 创建 Knowledge 面板并行 worktree | 成功 |
| 4 | `git worktree add ...ua-file-explorer...` | 创建文件浏览器并行 worktree | 成功 |
| 5 | `git worktree add ...ua-louvain...` | 创建 Louvain 分组并行 worktree | 成功 |
| 6 | `multi_agent_v1.spawn_agent` | 派发三个 worker 并行开发 | 成功 |
| 7 | `rg` / `sed` / `find` | 阅读 Cards 导航、命令面板、UA 参考源码和 Filter 当前实现 | 成功 |
| 8 | `mkdir -p agentic/tasks/202606191113-ua-cards-filter-quick-actions` | 创建任务目录 | 成功 |
| 9 | `apply_patch` | 创建任务文档 | 成功 |
| 10 | `apply_patch` | 新增 `cardsFilterSummary.ts`、Filter 面板摘要/组级全部按钮、locale、样式和测试 | 成功 |
| 11 | `npm run test -- ua-cards-filter-summary.test.ts ua-cards-edge-category-filters.test.ts` | 跑 Filter 聚焦测试 | 首次失败，发现默认 symbol 隐藏属于既有 detail level 语义；修正测试后通过，2 文件 / 9 测试 |
| 12 | `npm run test` | 跑完整前端测试 | 成功，73 文件 / 324 测试 |
| 13 | `npm run build` | 前端生产构建 | 成功，只有既有 lint warning |
| 14 | `scripts/deploy-frontend-cached.sh` | 部署 frontend 到 3000 | 成功，使用 cached deps image 并重启 `codescalpel-frontend` |
| 15 | `frontend-verify withPage` | 第一次真实页面打开 Filter 并截图 | 发现 onboarding 遮挡截图；关闭 onboarding 后确认面板 DOM 存在、console error 为 0 |
| 16 | `frontend-verify withPage` + `view_image` | 关闭 onboarding 后截图核查 Filter 面板 | 发现面板右侧被 viewport 裁切 |
| 17 | `apply_patch` | 修复 Filter 面板桌面 fixed 定位和移动抽屉高度约束 | 成功 |
| 18 | `npm run test -- ua-cards-filter-summary.test.ts ua-cards-edge-category-filters.test.ts` | 修复定位后回归聚焦测试 | 成功，2 文件 / 9 测试 |
| 19 | `scripts/deploy-frontend-cached.sh` | 重新部署 frontend 到 3000 | 成功 |
| 20 | `frontend-verify withPage` + `view_image` | 验证 Filter 面板不再被裁切 | 成功，panel right=1484 <= viewport 1500，console error 为 0 |
