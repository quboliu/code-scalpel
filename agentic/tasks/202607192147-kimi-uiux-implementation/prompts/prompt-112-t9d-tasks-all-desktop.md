# T9-D / P38：K3 自主设计与实施包（仅桌面）

你是 Kimi Code K3。本轮主导 T9-D 的 UI/UX 设计、实现、测试和报告；完成后停止，Codex 独立验收。

必须在分支 `feat/202607192147-kimi-uiux-lane-d-t9d-tasks-all-r2`。先读 T9-D/P38 计划、全页面评审、`useUnifiedTasks`、`tasks/all/page.tsx`、`task-row.tsx`、真实 API 与测试。仅桌面，不新增移动端专项。

完成 P38 #2/#3/#5：>100 行真实 react-virtuoso 虚拟化；将 stopTask 从吞错同步布尔改为可观测 async mutation（按 `${kind}:${id}` pending、两段确认、失败可重试，绝不误报成功）；清楚说明合流来源口径。状态必须诚实，保留 loading/error/empty/stale，补可达性与测试。不可虚构 API。

可写仅限 `src/lib/tasks/useUnifiedTasks.ts`、`src/app/(dashboard)/tasks/all/page.tsx`、`src/components/tasks/task-row.tsx`、直接相关测试（可新建 task-row-stop）、必要六语 messages、报告 `reports/t9d-tasks-all-implementation.md`、本 prompt。禁止共享 API/路由/全局 CSS/配置/Docker、其它 T9、main、commit/push/deploy/服务端口/外网/子 agent。

完成自检：相关 Vitest、typecheck、diff-check、六语同构和占位扫描。报告逐条映射、源码证据、测试、风险和文件清单。不得开始 T9-E。
