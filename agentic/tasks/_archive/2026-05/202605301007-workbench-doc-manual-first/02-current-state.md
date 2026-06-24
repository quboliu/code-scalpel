# 02 现状分析

## 文档信息

- Task ID: 202605301007-workbench-doc-manual-first
- 日期: 2026-05-30

## 当前状态

- `/workbench/doc` 已有 `createDraftMutation`，会调用 `api.docCreation.createDraft`。
- 空状态组件 `EmptyWorkbench` 当前主要提供“新建草稿”按钮。
- 中间编辑区只在已有 selected document 时出现。
- `createDraftMutation` 当前能创建空白草稿，但没有承载空状态正文输入。

## 缺口

- 用户无法在无草稿时直接输入正文后自动创建草稿。
- PRD 的 Manual-first 语义仍不完整。

## 结论

应在空状态组件中加入轻量标题/正文输入，并让创建草稿 mutation 接受 `{ title, markdown }` 输入，复用现有后端 API。
