# 交付总结：拆出蒸馏 prompt 文件

## 变更说明

本次新增 `pkg/api/doccreation/distill_prompts.go`，把写作范式蒸馏 / 精修相关 prompt 构建 Implementation 从 `distill.go` 中拆出，包括：

- `docParadigmDistillMaxSourceChars`
- `paradigmMarkdownSchema`
- `docParadigmDistillerPrompt`
- `docParadigmRefinerPrompt`
- `buildParadigmRefineUserPrompt`
- `resolveParadigmDistillerPrompt`
- `forceParadigmMarkdownContract`
- `buildParadigmDistillUserPrompt`
- `distillSourceBudgets`
- `attachmentValue`

`distill.go` 保留 Distillation 主流程、LLM 调用、模板版本写入和通用 helper。文件尺寸从 512 行降到 368 行。

## 架构结论

本次没有新增外部 Interface，也没有引入新的 Adapter；只是把内部 prompt 构建 Module 的 Implementation 集中到独立文件。这样能提升 `distill.go` 的 Locality：后续读主流程时不再被大段 prompt 文案打断，后续改 prompt 时也能在一个文件里完成。

## 验证结论

已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`

## 风险与后续

本次是纯布局重构，行为风险低。下一步建议继续处理 `doccreation` 中剩余热点，优先顺序可为：

1. 继续拆 `distill.go` 中模板写入 / 命名 helper。
2. 审视 `paradigm.go` 的写作范式 Interface 与 Implementation。
3. 回到 `dto.go` / `dto_responses.go` 做协议结构整理。

## 闭环状态

本切片已完成并通过验证。整体长期重构目标尚未完成，应继续按小任务推进。
