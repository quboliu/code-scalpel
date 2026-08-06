# 现状分析

## 当前实现位置

Markdown patch 相关实现当前位于 `pkg/api/doccreation/service.go` 约 2639-2948 行，包含：

- `markdownPatchFormatV1`
- `markdownPatchDocument`
- `markdownPatchOperation`
- `rangeAnchor`
- `planSelectionAnchor`
- `resolveTextAnchor`
- `spliceText`
- `rangeReplacementOverreach`
- `isSubstantialContext`
- `parsePlanSelectionAnchor`
- `buildMarkdownPatchForProposal`
- `applyProposalMarkdownPatch`
- `stripDocAgentConversationalPreamble`
- `hasDocAgentConversationalPreamble`
- `markdownPatchFromPatchJSON`
- `applyMarkdownPatchDocument`
- `appendSectionMarkdownFromPreview`
- `ensureSectionMarkdown`

`docCreationRuleStub` 与 render preview 关系更强，当前被 `renderProposalSectionMarkdown` 和 `renderProposalPreview` 使用，本轮不移动。

## 关键路径

1. `GeneratePlan` 从 agent 或 fallback 产出 `previewMarkdown`。
2. `stripDocAgentConversationalPreamble` 清理 agent 对话式开场。
3. `buildMarkdownPatchForProposal` 根据 Plan operation intent 生成 `markdown_patch`。
4. `ApplyProposal` 调用 `applyProposalMarkdownPatch`。
5. `applyMarkdownPatchDocument` 原子应用结构化 patch；缺失结构化 patch 时回退旧 Proposal 的 `previewMarkdown`。

## 上下游关系

- 上游：Plan、Document、agent preview、template、diagram references。
- 下游：Proposal `patch_json`、Document Revision、Diff 评审。
- 横向复用：`agent_runner.go` 使用 `parsePlanSelectionAnchor` 为 range edit skill 构造输入。

## 已知问题

- Patch 算法已经是一个相对独立的 module，但目前在 `service.go` 后半段，与模板渲染、diagram extraction、evidence footnote 等工具函数混排。
- 当前只有一个实现，不适合为本次整理引入 interface；按 deletion test，interface 会把复杂度搬到构造和调用上，不能提升 leverage。
- ADR 0008 已明确当前后端 Proposal 是整体原子应用，不支持逐 operation partial apply；本轮不能顺手改变这个契约。

## 现有验证

- `range_edit_test.go` 覆盖 text anchor 解析、range splice、replace_range 应用和越界检测。
- `service_test.go` 覆盖结构化 append section、replace section conflict、legacy preview fallback、Plan source project fallback 等 Proposal 应用行为。

## ADR / 领域约束

- `CONTEXT.md` 将 Proposal 定义为 AI 针对 Document 的一次编辑建议，以 markdown patch 表达，接受后产生 Revision。
- ADR 0008 修订明确当前 `applyProposal` 对 `patch_json.markdown_patch.operations` 整体原子应用；逐块采纳需后端契约变更，不能作为本次文件布局整理的一部分。
