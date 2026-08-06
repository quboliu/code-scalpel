# 现状分析

## 当前重复点

生产路径里存在多处 `models.DocumentRevision` 构造：

- `documents.go`
  - `UpdateDocument`：manual Revision，手写 patch/source/diagram/apply 默认值。
  - `createDocumentInTx`：initial Revision，手写默认值。
- `documents_revision_actions.go`
  - `RestoreDraftToRevision`：restore Revision，手写 patch/apply 默认值，source/diagram 从源 Revision 继承。
  - `ForkDraftFromRevision`：fork initial Revision，手写 patch/apply 默认值，source/diagram 从源 Revision 继承。
- `dlp.go`
  - `RedactDraftDLP`：manual Revision，patch 有 DLP 元数据，source/diagram/apply 默认值手写。
- `proposal_revision_write.go`
  - Proposal apply Revision，source/diagram/apply 均有业务来源，应显式保留。

## 已有保护

- `currentRevisionIDSnapshot` 已集中 parent Revision id 快照。
- Proposal apply、manual edit、DLP apply、Restore 已有 parent 不变量测试。
- 多条成功路径测试覆盖 Revision 内容和 current revision 更新。

## 问题

Revision 默认字段属于同一不变量，但当前由 caller 手写。新增 Revision 写入路径时，caller 必须记住多项默认值，Interface 负担偏高；这使当前 Module 偏浅，默认值知识没有 Locality。

## 架构判断

`documentRevisionWithDefaults` 是合适的内部 Module：它的 Interface 是“给一个部分 Revision，返回补齐默认字段的 Revision”，Implementation 隐藏默认 JSON 和默认 apply mode。删除它后，默认值复杂度会重新散落到多个 caller，因此能通过 deletion test。
