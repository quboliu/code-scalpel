# 现状分析

## 当前风险点

`rg` 显示仍有三处直接把 Document 当前 Revision 指针赋给新 Revision parent：

- `pkg/api/doccreation/documents.go`
  - `UpdateDocument` 手动编辑创建 Revision。
- `pkg/api/doccreation/documents_revision_actions.go`
  - `RestoreDraftToRevision` 从历史 Revision 恢复。
- `pkg/api/doccreation/dlp.go`
  - `RedactDraftDLP` apply=true 时创建脱敏 Revision。

上一轮已修复：

- `pkg/api/doccreation/proposal_revision_write.go`
  - Proposal apply 成功写入路径已复制 UUID 值。

## 当前测试覆盖

- `service_documents_test.go` 覆盖 CreateDocument 初始 Revision，但没有覆盖 UpdateDocument parent。
- `service_dlp_test.go` 覆盖 DLP apply 会创建 Revision 并更新 current revision，但没有断言 parent。
- 目前没有专门的 Restore/Fork Revision action 测试。
- `service_proposal_apply_test.go` 已覆盖 Proposal apply parent，并证明 pointer alias 问题真实存在。

## 调用链

- 手动编辑：`UpdateDocument` → 创建 manual Revision → 更新 `current_revision_id` → `tx.First(doc)`。
- Restore：`RestoreDraftToRevision` → 构造 restore Revision → 更新 Document 内容 → 创建 Revision → 更新 `current_revision_id` → `tx.First(doc)`。
- DLP apply：`RedactDraftDLP` → DLP redaction → 创建 manual Revision → 更新 Document markdown/current revision。

## 架构判断

这是一个小而明确的 deepening 机会。`currentRevisionIDSnapshot` 的 Interface 很窄：输入 Document，输出 current Revision id 的独立快照指针。删除该 Module 后，UUID 指针复制逻辑会重新分散到多个 caller，容易回到 pointer alias bug；因此它通过 deletion test，能提升 Locality。
