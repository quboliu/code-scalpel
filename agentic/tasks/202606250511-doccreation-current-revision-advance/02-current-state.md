# 02 现状分析

## 文档信息

- Task ID: 202606250511-doccreation-current-revision-advance
- 需求标题: 收拢 Document 当前 Revision 推进逻辑
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/documents.go`
  - `UpdateDocument`：手动编辑时更新 Document 内容、创建 Revision、更新 `current_revision_id`。
  - `createDocumentInTx`：创建 Document 后创建初始 Revision，再更新 `current_revision_id`。
- `pkg/api/doccreation/documents_revision_actions.go`
  - `RestoreDraftToRevision`：恢复历史 Revision 时更新 Document 内容、创建 restore Revision、更新 `current_revision_id`。
  - `ForkDraftFromRevision`：从历史 Revision fork 新 Document 后创建初始 Revision、更新 `current_revision_id`。
- `pkg/api/doccreation/dlp.go`
  - `RedactDraftDLP`：DLP apply 时创建 Revision，并在 Document updates 中写入 `current_revision_id`。
- `pkg/api/doccreation/proposal_revision_write.go`
  - `writeAppliedProposalRevisionWithDB`：Proposal apply 时创建 Revision，更新 Document 和 Proposal 状态。
- `pkg/api/doccreation/documents_revisions.go`
  - 当前已有 `currentRevisionIDSnapshot` 和 `documentRevisionWithDefaults`，但只覆盖局部知识。

## 2. 关键路径

1. 找到可写 Document。
2. 计算下一份 markdown / content。
3. 基于写入前 `CurrentRevisionID` 构造 `ParentRevisionID`。
4. 创建 `DocumentRevision`。
5. 更新 Document 内容字段和 `current_revision_id`。
6. 必要时更新 Proposal 状态。
7. 返回 Document / Revision。

## 3. 调用链

- 手动编辑: `UpdateDocument` → `tx.Model(doc).Updates` → `tx.Create(&rev)` → `tx.Model(doc).Update("current_revision_id", rev.ID)`。
- 初始创建: `CreateDocument` → `createDocumentInTx` → `tx.Create(&revision)` → `tx.Model(&doc).Update("current_revision_id", revision.ID)`。
- Restore: `RestoreDraftToRevision` → 更新 Document 内容 → `tx.Create(restoredRevision)` → `tx.Model(doc).Update("current_revision_id", restoredRevision.ID)`。
- Fork: `ForkDraftFromRevision` → `tx.Create(&doc)` → `tx.Create(revision)` → `tx.Model(&doc).Update("current_revision_id", revision.ID)`。
- DLP apply: `RedactDraftDLP` → `tx.Create(&nextRevision)` → `tx.Model(doc).Updates(... current_revision_id ...)`。
- Proposal apply: `writeAppliedProposalRevisionWithDB` → `tx.Create(&revision)` → `tx.Model(input.doc).Updates(... current_revision_id ...)` → Proposal 状态更新。

## 4. 已知问题

- 当前 caller 的 Interface 过宽：每个 caller 都要知道如何把 Revision 推进为当前 Revision。
- `current_revision_id` 更新存在两种 Implementation 形态：单独 `Update` 与并入 `Updates` map。
- `doc.CurrentRevisionID` 的内存同步由 caller 自己处理，有些路径 refetch，有些路径手动赋值。
- 如果后续新增写入路径，容易绕过 `documentRevisionWithDefaults` 或忘记 parent 快照。

## 5. 影响上下游

- 上游：文档创作服务内部写入路径。
- 下游：Document 详情、Revision 列表、Proposal apply、DLP apply、导出到 Space 等读取 current Revision 的流程。
- 外部 API：不应变化。

## 6. Explore 结论

使用 `improve-codebase-architecture` 术语看，这里存在一个 Shallow Module 问题：`documentRevisionWithDefaults` 只收拢默认字段，不能给 caller 足够 Leverage。删除它后复杂度会重新散回多个 caller；同理，“推进 current Revision”的知识也已经在多个 caller 重复出现，适合形成更深的包内 Module，以提升 Locality。

本环境未使用 Explore subagent，因为当前工具规则没有用户显式授权子代理；改为本地搜索与文件阅读。
