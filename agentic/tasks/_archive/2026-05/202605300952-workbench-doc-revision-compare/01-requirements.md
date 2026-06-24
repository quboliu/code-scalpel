# 01 需求分析

## 文档信息

- Task ID: 202605300952-workbench-doc-revision-compare
- 日期: 2026-05-30
- 任务类型: A 级前端功能迭代

## 背景

`202605300946-workbench-doc-status-review` 已确认 Workbench Doc 具备草稿、proposal、revision、恢复和 fork 的 MVP 闭环，但 PRD 中“版本历史支持查看、对比、恢复、从旧版本另存为新文档”仍缺少“查看”和“对比”的 UI 操作。

## 目标

- 在 `/workbench/doc` 的版本列表中补上历史 revision 快照查看。
- 支持把任一历史 revision 与当前 revision 做轻量对比。
- 保留现有恢复到版本、另存为新草稿操作。
- 不引入新的后端 API，不扩大到完整 diff 编辑器或回滚策略调整。

## 非目标

- 不实现三方 merge 或复杂 patch 合并。
- 不实现完整 side-by-side rich markdown diff。
- 不调整 revision/proposal 数据模型。
- 不接入真实 agent trace 或 citation 体系。

## 影响范围

- 前端页面: `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 任务档案: `agentic/tasks/202605300952-workbench-doc-revision-compare/`

## 验收标准

- 版本列表每条 revision 有“查看”操作。
- 版本列表每条 revision 可与当前 revision 做轻量对比。
- 对比至少展示新增/删除/修改行数和左右文本快照。
- 当前恢复/fork 操作仍保留。

## 风险

- 当前只做轻量行级对比，不等价于语义级 Markdown AST diff。
- 未运行测试时不能宣称已通过验证，只能说明代码已实施。
