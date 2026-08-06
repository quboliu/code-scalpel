# 设计方案

## 候选方案

### 方案 A：在每个 caller 内手写复制

优点：改动直观。

缺点：复制逻辑分散，后续新增 Revision 写入点容易遗漏；Locality 差。

### 方案 B：新增 `currentRevisionIDSnapshot`

新增私有 helper：

```go
func currentRevisionIDSnapshot(doc *models.Document) *uuid.UUID
```

语义：返回 Document 当前 Revision id 的独立指针快照；nil Document 或 nil CurrentRevisionID 返回 nil。

优点：Interface 小；领域语义清楚；所有 Revision parent 写入点复用同一 Module。

缺点：新增一个 helper，但它能通过 deletion test。

### 方案 C：把所有 Revision 写入路径统一成一个大 Module

优点：理论上最集中。

缺点：当前手动编辑、DLP、Restore、Proposal apply 的上下文差异较大，本轮强行统一会扩大 Interface，形成过早抽象。

## 最终方案

采用方案 B。新增私有 helper，并替换所有 parent 写入点。暂不统一所有 Revision 写入流程。

## 实施切片

1. 在 `documents_revisions.go` 增加 `currentRevisionIDSnapshot`。
2. 替换 `documents.go`、`documents_revision_actions.go`、`dlp.go`、`proposal_revision_write.go` 中的 parent 赋值。
3. 增加测试：
   - `TestUpdateDocumentKeepsParentRevisionSnapshot`
   - `TestRedactDraftDLPApplyKeepsParentRevisionSnapshot`
   - `TestRestoreDraftToRevisionKeepsParentRevisionSnapshot`
4. 运行目标包测试、相关包测试、server build、diff check。

## 兼容性

- 持久化值不变；只是防止返回对象的指针被后续扫描污染。
- nil current revision 仍保持 nil。
- 不改变 API response 字段名或数据库列。

## 回滚方案

如出现问题，可将 helper 调用恢复为原字段赋值。本轮无 schema 和公共 Interface 变更，回滚低风险。
