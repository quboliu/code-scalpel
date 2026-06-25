# 现状分析

## 当前实现

`GeneratePlan` 当前事务体包含以下步骤：

1. 读取 Plan。
2. 验证 source project、template、diagram references。
3. 根据 `plan.TargetDocumentID` 创建或查找目标 Document。
4. 构造 Proposal。
5. 持久化 Proposal 与 trace graph。
6. 按需 auto apply。

第 3 步是目标 Document 准备逻辑，包含两条路径：

- 无目标 Document：调用 `createDocumentInTx` 创建草稿 Document 和初始 Revision，回写 `target_document_id` 与 `status=executed`。
- 有目标 Document：调用 `findOwnedDocumentWithDB` 和 `findCurrentRevisionWithDB`，更新 `status=executed`。

## 测试现状

当前 `service_generation_test.go` 的 `GeneratePlan` 测试都使用已有 `TargetDocumentID`，没有覆盖空目标路径。抽取前需要补足测试，否则新建 Document / 初始 Revision / Plan 回写的行为缺少直接证据。

## 架构判断

从 Module Depth 看，目标 Document 准备逻辑不是 pass-through。删除这个潜在 Module 会把 Document 创建、Revision 选择、Plan 状态回写规则留在 `GeneratePlan` 中，使事务编排持续混杂细节。抽出后，`GeneratePlan` 只需要知道“为 Plan 准备目标 Document 和当前 Revision”，复杂 Implementation 集中在一个内部 Module，提高 Locality。
