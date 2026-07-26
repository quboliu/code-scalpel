# T9-C / P36、P37、P40#6：K3 自主设计与实施包（仅桌面）

你是 Kimi Code K3。本轮由你主导 T9-C 的 UI/UX 设计、生产实现、测试与报告；Codex 仅在完成后独立验收。不要只写计划，必须交付代码。

## 范围与目标

- 分支必须是 `feat/202607192147-kimi-uiux-lane-c-t9c-tasks-agent-r2`，否则停止不写。
- 先读实施计划 T9-C/P36/P37/P40#6、全页面评审，以及当前 tasks overview/agent 页、既有 Donut/formatDate、相关测试与 API 真实契约。源码事实优先。
- 仅桌面；用户明确不要移动端专项，不得新增移动端断点、抽屉或专属移动交互。
- 完成：Tasks 总览时间语义、停滞出口、运行列表约束与 KPI 网格；Agent 页单一 `generated_at` 来源、成功率阈值、表格语义/阈值说明、工作流链完整性；`/tasks/agent?session=<id>` 的近期会话定位/高亮/未命中提示。保持已有状态诚实、加载/错误/空/陈旧数据、键盘/ARIA/焦点/对比度/reduced-motion；不虚构后端会话查询 API。

## 边界

可写：`src/app/(dashboard)/tasks/page.tsx`、`src/app/(dashboard)/tasks/agent/page.tsx`、其直接测试（含既有 overview/agent tests）、必要六语 messages、`agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9c-tasks-agent-implementation.md`、本 prompt。

禁止：共享 Donut/API/hook/路由/全局 CSS/配置/Docker、T9-D—G、main；不 commit/push/merge/deploy/服务端口/外网/子 agent。

## 自检与停止

补精准测试；运行相关 Vitest、typecheck、diff-check、六语同构/占位扫描。报告逐条映射、源码证据、状态与无障碍、测试结果、风险与写入清单。完成 T9-C 后停止，不开始 T9-D。
