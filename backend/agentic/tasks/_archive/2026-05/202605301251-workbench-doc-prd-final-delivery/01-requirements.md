# 01-requirements.md

## 任务背景

GitHub Issue #30 / Workbench Doc PRD 已按 Stage 1-11 完成功能实现、验证和 canonical PRD 矩阵校准。当前需要按仓库标准完成最终交付任务档案、提交代码，并回写/关闭 Issue #30。

## 任务目标

- 汇总 Issue #30 的 PRD 闭环状态。
- 记录最终验证证据。
- 确认后置边界不阻塞本轮代码闭环。
- 作为最终 commit message 的 task-id。

## 非目标

- 不新增功能。
- 不重写 Stage 1-11 的详细设计文档。
- 不把自动发现项目、联网搜索、评论线程、多人实时协同或完整 agent trace graph 纳入本轮阻塞项。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 矩阵闭环 | canonical PRD 矩阵不再含阻塞状态。 |
| AC-2 | 验证完成 | Go 核心包、前端类型检查、完整 smoke 结果已记录。 |
| AC-3 | 提交准备 | 当前改动范围与 Issue #30 对齐。 |
| AC-4 | Issue 回写 | 提交后在 Issue #30 评论闭环摘要并关闭。 |
