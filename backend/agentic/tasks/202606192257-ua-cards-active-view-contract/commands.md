# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && git worktree add ../code-scalpel-feat-ua-cards-active-view-contract -b feat/ua-cards-active-view-contract HEAD` | 创建 active-view 合同 worktree | 成功；task-id `202606192257-ua-cards-active-view-contract` |
| 2 | `apply_patch` | 创建任务文档 | 成功 |
| 3 | `sed -n ... ua-cards-navigation-history.test.ts` | 阅读现有 navigation history 测试 | 成功 |
| 4 | `apply_patch` | 改造 `cardsNavigationHistory.ts`，将 history 升级为 source-aware context | 成功 |
| 5 | `apply_patch` | 改造 `useCardsNavigation.ts`，支持 source-aware history back/jump 与 view mode sync | 成功 |
| 6 | `apply_patch` | 改造 `CardsGraphView.tsx`，接入 graphViewMode 到 navigation，并阻断非 structural mode 的 structural sidebar selection | 成功 |
| 7 | `apply_patch` | 更新 navigation focused tests | 成功 |
| 8 | `npm test -- ua-cards-navigation-history.test.ts` | 首次在 worktree 直接跑测试 | 失败；worktree 未安装 `node_modules`，找不到 `vitest` |
| 9 | `NODE_PATH=... vitest run ua-cards-navigation-history.test.ts` | 尝试复用主仓依赖运行测试 | 失败；Vite import analysis 仍无法从 worktree 解析 `react` 等依赖 |
| 10 | `rm -rf node_modules && ln -s .../code-scalpel/web/app/node_modules node_modules` | 临时复用主仓依赖目录，避免重复安装 | 成功；验证结束后已删除 |
| 11 | `vitest run ua-cards-navigation-history.test.ts` | 跑 focused navigation 测试 | 首次失败 1 个断言；修正 view switch 不入 history 后通过，10/10 |
| 12 | `vitest run ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-knowledge-search.test.ts ua-cards-command-registry.test.tsx ua-cards-selection-info-panel.test.tsx ua-cards-knowledge-info-panel.test.tsx` | 跑关联 Cards 测试组 | 首次 smoke 断言仍按旧 structural 详情；更新为 KnowledgeInfoPanel 后通过，6 个文件 25 个用例 |
| 13 | `npm run build` | 前端构建与类型检查 | 成功；仅既有 lint warnings |
| 14 | `rm node_modules && git status --short --branch` | 删除临时依赖软链并确认待提交文件 | 成功 |
