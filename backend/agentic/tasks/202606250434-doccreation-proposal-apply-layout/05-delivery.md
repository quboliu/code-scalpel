# 交付总结

## 交付内容

- 新增 `pkg/api/doccreation/proposal_revision_write.go`。
- 将 Proposal 成功应用后的 Revision 创建、Document 更新、Proposal applied 状态更新收拢到 `writeAppliedProposalRevisionWithDB`。
- 简化 `applyPendingProposalWithTx`，使其保留 Proposal 查找、pending 校验、base Revision 冲突、markdown patch 应用等前置阶段。
- 新增 `TestApplyProposalPersistsAppliedRevisionState`，并修复测试暴露的 Revision parent pointer alias 问题。
- 推送后已重建最新 server，并通过真实浏览器轻量复验。

## 验收结论

本轮重构已闭环。`applyPendingProposalWithTx` 的成功写入阶段被集中到私有 Module，提升了写入顺序和状态更新的 Locality；相关测试、构建、空白检查、server 重部署和轻量浏览器复验均通过。

## 后续建议

后续可以继续审视其他 `DocumentRevision.ParentRevisionID: doc.CurrentRevisionID` 写入点，例如 `documents.go`、`dlp.go`、`documents_revision_actions.go`。这些位置可能有同类 pointer alias 风险，但应单独建小切片验证，不在本轮扩大。
