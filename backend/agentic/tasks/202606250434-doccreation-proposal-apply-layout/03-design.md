# 设计方案

## 候选方案

### 方案 A：只补测试，不改布局

优点：最小改动。

缺点：不能提升 Locality，`applyPendingProposalWithTx` 仍承载过多 Implementation 细节。

### 方案 B：抽出私有写入 Module

新增 `writeAppliedProposalRevisionWithDB`，输入 Proposal、Document、next markdown、apply mode、change kind。Module 内部读取 Revision 溯源字段，创建 Revision，更新 Document，更新 Proposal，返回三者。

优点：Interface 小而明确；写入顺序集中；测试可以围绕应用成功后的持久化一致性验证。

缺点：会新增一个内部结构和文件，但不扩大公共 Interface。

### 方案 C：为 Proposal application 引入可替换 Interface

优点：理论上可测试替换。

缺点：当前只有一个实现，会形成假 Seam；不符合 “One adapter = hypothetical seam. Two adapters = real seam.”。

## 最终方案

采用方案 B。只抽私有内部 Module，不引入 Adapter，不改公共行为。

## Module 设计

### `writeAppliedProposalRevisionWithDB`

Interface：

- 输入：`tx`、`userID`、`proposal`、`doc`、`nextMarkdown`、`applyMode`、`changeKind`。
- 输出：更新后的 Proposal、创建的 Revision、重新读取后的 Document。
- 错误：透传溯源读取、Revision 创建、Document 更新、Proposal 更新、Document 重读错误。

Implementation：

1. 读取 source project ids、template version id、diagram usages。
2. 用 `nextMarkdown` 和当前 Document content 构造 `DocumentRevision`。
3. 创建 Revision。
4. 更新 Document 的 `markdown`、`content`、`word_count`、`current_revision_id`。
5. 更新 Proposal 为 applied 并写 `applied_revision_id`。
6. 重新读取 Document 并返回。

## 实施切片

1. 新增 `proposal_revision_write.go`。
2. 修改 `applyPendingProposalWithTx`，保留查找、状态校验、base conflict、patch 应用；写入阶段委托新 Module。
3. 新增 `TestApplyProposalPersistsAppliedRevisionState`。
4. 跑目标包测试、相关包测试、server build、diff check。

## 兼容性

- HTTP response 不变。
- 数据库 schema 不变。
- Proposal / Revision / Document 字段写入值不变。
- 事务边界不变。

## 回滚方案

如出现问题，可删除 `proposal_revision_write.go`，把 Revision 创建、Document 更新、Proposal 更新逻辑恢复到 `applyPendingProposalWithTx`。无 schema 和公共 Interface 变更，回滚成本低。
