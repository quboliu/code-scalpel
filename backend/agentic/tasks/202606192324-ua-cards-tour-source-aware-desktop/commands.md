# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd && git rev-parse --show-toplevel && git status --short --branch` | 确认主仓库路径、分支与脏文件状态 | 成功；主工作区在 `main`，存在既有无关脏文件 |
| 2 | `git rev-parse e754a020^{commit} && git branch --list feat/ua-cards-tour-source-aware-desktop && git worktree list --porcelain` | 确认基线 commit、目标分支与现有 worktree | 成功；基线存在，目标分支未占用 |
| 3 | `git worktree add ../code-scalpel-feat-ua-cards-tour-source-aware-desktop -b feat/ua-cards-tour-source-aware-desktop e754a020` | 从指定基线创建外部 worktree 与任务分支 | 成功 |
| 4 | `git status --short --branch` | 确认新 worktree 初始状态 | 成功；新 worktree 干净 |
| 5 | `rg --files agentic/tasks/202603100322-_template AGENTS.md docs/engineering/testing.md tests/README.md` | 查找任务模板与测试入口文档 | 成功 |
| 6 | `ls -la agentic/tasks/202603100322-_template` | 查看任务模板文件列表 | 成功 |
| 7 | `mkdir -p agentic/tasks/202606192324-ua-cards-tour-source-aware-desktop` | 创建任务文档目录 | 成功 |
| 8 | `pwd && git status --short --branch` | 用户中断后确认继续操作只在指定 worktree | 成功；当前目录为指定 worktree，分支为 `feat/ua-cards-tour-source-aware-desktop` |
| 9 | `find agentic/tasks/202606192324-ua-cards-tour-source-aware-desktop -maxdepth 1 -type f -print \| sort && git status --short -- agentic/tasks/202606192324-ua-cards-tour-source-aware-desktop` | 确认 task 文档已在正确 worktree | 成功；task 文档目录在当前 worktree 未跟踪 |
| 10 | `rg -n "tourSteps\|focusTourNode\|goLearnTourStep\|useCardsTour\|CardsLearnPanel\|reference\|reveal\|tour" .../CardsGraphView.tsx` | 搜索 CardsGraphView 中 Tour / Learn 接线 | 成功；确认 activeTourSteps、focus、reveal 位置 |
| 11 | `rg -n "type Cards.*Source\|CardsGraphSource\|activeSource\|viewSource\|source" web/app/src/app/.../cards` | 搜索 Cards source 相关类型与调用 | 成功；确认 `CardsGraphViewMode` 为 source 类型基础 |
| 12 | `rg -n "buildCardsTourSteps\|buildCardsKnowledgeTourSteps\|buildCardsDomainTourSteps\|CardsTourStep\|useCardsTour\|CardsLearnPanel\|ua-cards-learn" web/app/src --glob '*.{test,spec}.{ts,tsx}'` | 查找现有 Tour / Learn 测试 | 成功；确认需更新 highlight 与 LearnPanel parity 测试 |
| 13 | `rg -n "Tour\|tour\|Learn\|learn\|guided\|walkthrough\|reference\|reveal\|source" /home/quboliu/WorkSpace/Test/Understand-Anything/...` | 搜索 UA Tour / Learn 参考实现 | 成功；定位 `LearnPanel.tsx` 与 `store.ts` |
| 14 | `rg -n "tourActive\|tourStep\|startTour\|stopTour\|nextTourStep\|prevTourStep\|tour" /home/quboliu/WorkSpace/Test/Understand-Anything/.../dashboard/src` | 搜索 UA dashboard tour 状态管理 | 成功；确认 UA 以当前 graph tour 为准 |
| 15 | `git -C <worktree> diff --stat HEAD` | 接管时核查 Codex Worker G 留下的 7 个未提交改动文件 | 成功；+261/-66，7 文件全符合 03 设计变更点 |
| 16 | `git -C <worktree> diff HEAD -- cardsTour.ts useCardsTour.ts CardsGraphView.tsx CardsSidebar.tsx CardsLearnPanel.tsx` | 审查各文件具体改动内容 | 成功；改动完整，覆盖 source-aware 合同所有层次 |
| 17 | `git -C <worktree> diff HEAD -- ua-cards-tour-highlight.test.tsx ua-cards-learn-panel-parity.test.tsx` | 审查测试文件改动 | 成功；新增 knowledge/domain 聚焦测试与视图切换隔离测试 |
| 18 | `cd web/app && npm test -- --run src/__tests__/codesets/ua-cards-tour-highlight.test.tsx src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx` | 运行两个 focused Vitest 文件 | 成功；2 测试文件，7 用例，全部通过，Duration ~994ms |
| 19 | `cd web/app && npm run build` | 生产构建验证类型检查 | 成功；`✓ Compiled successfully`，无 TypeScript error，无新增 ESLint warning |
| 20 | `git -C <worktree> add agentic/tasks/202606192324-ua-cards-tour-source-aware-desktop/ web/app/src/...（7 个文件）` | 暂存全部改动 | 成功 |
| 21 | `git -C <worktree> commit -m "feat(cards): ..."` | 提交 | 成功 |
