# T9-B / P20 范式详情：K3 自主设计与实施包（仅桌面）

你是 Kimi Code K3。本轮由你主导 T9-B 的 UI/UX 设计、实现、测试与实施报告；Codex 只在你自然结束后独立验收。不要只写建议，必须交付可运行代码。

## 目标

- 当前分支必须是 `feat/202607192147-kimi-uiux-lane-b-t9b-paradigm-detail-r2`，否则停止且不写文件。
- 先读 T9-B/P20 的实施计划与全页面评审、现有 `detail-page.tsx`、`ParadigmEditForm.tsx`、真实 `ConfirmDialog` 契约与相邻测试。以源码事实为准。
- 保持当前亮色基础设计语言和桌面信息密度。用户明确不做移动端专项：不得新增移动端断点、抽屉或专属移动交互。

完成 `/paradigms/[id]` 的 T9-B 条目：冻结/只读状态使用已有 ConfirmDialog 并上移 owner 区；旧版本有明确提示；阅读正文收敛 `max-w-[820px]` 并有正确焦点；编辑 dirty 保护在表单内部计算并在离开前确认；不丢内容、不假装 API、不降级现有行为；完整覆盖 loading/error/empty 与键盘、焦点、ARIA、对比度、reduced-motion。

## 读写边界

可写仅限：`src/modules/paradigms/pages/detail-page.tsx`、`src/modules/paradigms/components/ParadigmEditForm.tsx`、直接相关页面/组件测试、必要六语 `messages/*.json`、`agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9b-paradigm-detail-implementation.md`、本 prompt。禁止改共享 ConfirmDialog、API/路由/全局 CSS/配置/Docker、其它 T9、main；不提交/推送/部署/服务/端口/外网/子 agent。

## 自检与停止

补精准测试；运行相关 Vitest、`npm run typecheck`、`git diff --check`、六语同构与占位扫描。报告逐条映射、源码证据、测试结果、风险/阻塞和写入清单。完成 T9-B 后立即停止，不进入 T9-C。
