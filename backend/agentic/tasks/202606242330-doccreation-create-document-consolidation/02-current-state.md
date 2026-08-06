# 现状分析

## 当前实现位置

`documents.go` 当前包含：

- `CreateDocument`
- `ListDocuments`
- `GetDocument`
- `UpdateDocument`
- `createDocumentInTx`

其中 `CreateDocument` 和 `createDocumentInTx` 都包含：

- `ensureCreationDraftsCollection`
- title trim 与 `"无标题文档"` 默认值
- `normalizeJSON(req.Content, "{}")`
- `models.Document` 创建字段
- `models.DocumentRevision` initial 创建字段
- `current_revision_id` 更新

## 调用链

- HTTP `CreateDocument` / `CreateDraft` handler 调用 `Service.CreateDocument`。
- Plan generation 中创建新 Document 时调用 `createDocumentInTx`。

## 相关测试

现有 `doccreation` 包测试通过多条路径间接覆盖 Document 与 Revision 行为，但没有一个专门针对 `Service.CreateDocument` 公开入口的窄测试。为了让本次收敛更有证据，需要新增测试锁住：

- 默认标题。
- 创建 initial Revision。
- Document 的 `current_revision_id` 指向 initial Revision。
- Bucket collection 被创建并关联。

## 领域语境

`CONTEXT.md` 明确 Document 是文档创作的持久实体，markdown 是内容真源；Revision 是 Document markdown 在某时刻的不可变快照。ADR 0008 要求 markdown-centric 的链路保持稳定，ADR 0012 要求摘要生成在后台异步，不阻塞保存。

## 已知问题

当前两份创建 implementation 是浅重复：`CreateDocument` 作为公开 Interface 有价值，但它内部不应复制创建字段。`createDocumentInTx` 已经是事务内创建 Module，删除重复能提高 locality。

## 影响上下游

`CreateDocument` 返回值、错误语义和后台摘要触发不变。`plans_generation.go` 继续使用 `createDocumentInTx`。本次不改变 handler 和 DTO。

## 架构判断

本切片不是新增 seam，而是让现有内部 Module 承担唯一创建 implementation。按 deletion test，删除重复代码会集中复杂度，而不是把复杂度推到调用方。
