# 03 方案设计

## 文档信息

- Task ID: 202605300952-workbench-doc-revision-compare
- 日期: 2026-05-30

## 候选方案

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A | 新增完整 diff viewer 组件 | 体验更完整，但范围较大，可能引入新依赖 |
| B | 在现有版本卡片中内联展开快照和轻量行级对比 | 范围小，复用现有 revision 数据，适合作为下一步闭环 |

## 最终方案

采用方案 B。

## 变更点

- 在 `WorkbenchTracePanel` 内维护被查看 revision 和被对比 revision 的本地状态。
- 版本卡片新增“查看”和“对比当前”按钮。
- “查看”展示该 revision 的 markdown 快照预览。
- “对比当前”使用最新 revision 作为当前版本，展示行级统计与左右文本快照。
- 增加纯前端 helper 计算轻量 diff 统计，不改变后端数据。

## 兼容性

- 不修改 API contract。
- 不修改数据库。
- 不影响 proposal apply/reject、recover、fork 的现有调用。

## 验证方案

- 本轮默认不运行测试或构建。
- 建议后续验证：打开 `/workbench/doc`，创建多个 revision，确认版本列表能查看快照、对比当前、恢复和 fork 操作仍可点。
