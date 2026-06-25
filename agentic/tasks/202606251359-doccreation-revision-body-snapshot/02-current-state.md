# 02 现状分析

## 文档信息

- Task ID: 202606251359-doccreation-revision-body-snapshot
- 日期: 2026-06-25

## 1. 当前实现位置

| 文件 | 当前职责 |
| --- | --- |
| `pkg/api/doccreation/documents_revisions.go` | 创建当前 Revision，推进 `current_revision_id` |
| `pkg/api/doccreation/documents.go` | 创建 Document、手动编辑 Document |
| `pkg/api/doccreation/proposal_revision_write.go` | Proposal apply 后写入 Revision |
| `pkg/api/doccreation/documents_revision_actions.go` | restore / fork Revision |
| `pkg/api/doccreation/dlp.go` | DLP 脱敏 apply 写入 Revision |

## 2. 当前调用模式

正文变更路径通常执行两件事：

1. 构造 `models.DocumentRevision{MarkdownSnapshot, ContentSnapshot, ...}`。
2. 传入 `documentUpdates` map，包含 `markdown`、可选 `content`、`word_count`。

当前调用方各自手写这些字段。

## 3. 关键现状

- Proposal apply、restore、manual edit 都同时更新 `markdown`、`content` 和 `word_count`。
- DLP apply 只更新 `markdown` 和 `word_count`，Revision 仍保留当前 `content` snapshot。
- Document 创建和 fork 创建新 Document 后，只需要通过 `createCurrentRevisionWithDB` 设置 `current_revision_id`。
- `documentUpdatesWithCurrentRevision` 已保证不修改调用方传入的 map。

## 4. 已知问题

- `computeWordCount` 的调用散落在多个 Revision 写入调用方。
- `MarkdownSnapshot` / `ContentSnapshot` 与 Document body updates 的一致性依赖调用方自觉。
- DLP markdown-only 特例缺少显式 Interface 表达。

## 5. 上下游影响

### 5.1 上游

- 手动编辑、Proposal apply、Revision restore、DLP apply 都会产生新的 Revision。

### 5.2 下游

- Document list / detail 读取 `word_count`、`markdown`、`content`。
- Revision list / detail 读取 snapshot 字段。
- 前端 diff、恢复、DLP 结果展示依赖这些字段。

## 6. 测试现状

- `service_documents_test.go` 覆盖创建和手动编辑 Revision。
- `service_proposal_apply_test.go` 覆盖 Proposal apply 的 Revision 和 Document 当前状态。
- `service_revision_actions_test.go` 覆盖 restore。
- `service_dlp_test.go` 覆盖 DLP apply 创建 Revision。
- `documents_revisions_test.go` 覆盖 `createCurrentRevisionWithDB` 基础行为。

## 7. 现状结论

- 可以新增 `documentRevisionBody` 包内 Module，集中 body snapshot 和 document update map。
- 本轮不需要改外部 Interface 或 schema。
- DLP markdown-only 行为需要作为显式方法或构造函数保留。
