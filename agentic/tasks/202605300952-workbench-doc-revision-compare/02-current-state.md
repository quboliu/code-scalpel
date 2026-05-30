# 02 现状分析

## 文档信息

- Task ID: 202605300952-workbench-doc-revision-compare
- 日期: 2026-05-30

## 当前状态

- `/workbench/doc` 已接入 `api.docCreation.listDraftRevisions`。
- 页面左栏版本区展示最近 revision，已有“恢复到版本”和“另存为新草稿”。
- `DocCreationRevision` 前端类型包含 `markdown_snapshot`，后端 revision 响应也返回该字段。
- 现有 UI 没有直接查看 revision 正文快照，也没有当前版本与历史版本的对比入口。

## 可复用能力

- 现有 revisions query 已经提供所需数据，无需新增 API。
- 现有按钮、Badge、formatDate 和左栏卡片样式可复用。
- 当前 revision 可按 revisions 列表的最新项作为轻量对比基准。

## 缺口

- 缺少 revision snapshot 展开面板。
- 缺少轻量 diff 统计和左右快照展示。
- 当前版本历史区只支持动作，不支持审阅。

## 结论

本轮适合做前端单页增强：在现有版本列表内补上查看/对比，不改后端模型和 API。
