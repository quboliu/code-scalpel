# 02 现状分析

## 当前行为

- `GeneratePlan` 会写入 `DocumentChangeProposal.PatchJSON`，但里面主要是 operation、goal、source、template、diagram、generated_by 等元数据。
- `DocumentChangeProposal.PreviewMarkdown` 保存完整预览。
- `ApplyProposal` 内部的 `applyPendingProposalWithTx` 直接使用 `foundProposal.PreviewMarkdown` 作为下一版正文。
- 当前冲突检测只有 base revision mismatch；没有结构化 section patch 冲突。

## 风险

- 只信任完整 preview 会让 proposal 无法表达“追加章节”或“替换章节”的真实操作语义。
- 后续 citation/evidence、trace、AST diff UI 都缺少稳定 patch 数据。
- `replace_section` 找不到目标章节时仍可能整篇覆盖，违背 PRD 的审查和冲突语义。

## 可复用基础

- `DocumentProposalOpReplaceDocument`、`DocumentProposalOpAppendSection`、`DocumentProposalOpReplaceSection` 常量已经存在。
- `ErrProposalConflict` 已存在并已被 handler 映射成 HTTP 409。
- proposal 状态已有 `conflicted`。
- revision 已保存 `PatchJSON`，可保留结构化 patch 证据。
