# 现状分析：蒸馏 prompt 布局

## 当前实现位置

`pkg/api/doccreation/distill.go` 当前承担多类职责：

- Distillation 主流程：`DistillParadigm`、`ParadigmTurn`、`refineParadigmTurn`。
- 源文章查询与候选范式生成：`distillSourceDocuments`、`distillParadigmCandidateFromDocuments`、`completeParadigmCandidate`。
- LLM 调用：`completeRawLLM`、`completeRawLLMWithModel`。
- prompt 相关：`paradigmMarkdownSchema`、`docParadigmDistillerPrompt`、`docParadigmRefinerPrompt`、`buildParadigmDistillUserPrompt`、`buildParadigmRefineUserPrompt`、`resolveParadigmDistillerPrompt`、`forceParadigmMarkdownContract`。
- 模板版本写入与命名：`distillTemplateVersion`、`distillTemplateName`、`findMutableTemplate`。
- 通用 helper：`parseRequiredUUIDs`、`uuidStrings`、`truncateWithMarker`、`emptyAsUnset`。

## 领域约束

`CONTEXT.md` 中「蒸馏（Distillation）」定义为从 1..N 篇已有 Document 的 structure / format / reasoning 出发，产出候选模板版本，且绝不自动改动源文章绑定。`docs/adr/0011-document-template-as-writing-paradigm.md` 补遗明确当前范式主路径是固定 schema 的 markdown，而不是 JSON 表单。

因此 prompt 构建需要继续保持：

- 输出完整范式 Markdown。
- 固定章节 schema。
- 蒸馏只读源文章，不产生绑定副作用。

## 关键路径

`DistillParadigm` / `ParadigmTurn` 调用 `distillParadigmCandidateFromDocuments`，后者使用 `resolveParadigmDistillerPrompt` 与 `buildParadigmDistillUserPrompt` 生成 LLM 输入；精修路径使用 `docParadigmRefinerPrompt` 与 `buildParadigmRefineUserPrompt`。

## 已有测试

`pkg/api/doccreation/distill_test.go` 已覆盖：

- system prompt 使用 `docParadigmDistillerPrompt`。
- user prompt 包含源文章标题与「结构提取」。
- 精修路径使用 `docParadigmRefinerPrompt`。
- 精修 user prompt 包含「当前范式 Markdown：」和「精修指令：」。

这些测试足以兜住本次纯移动风险。

## 当前问题

从 Module 角度看，`distill.go` 的 Interface 没变，但 Implementation 内部信息密度过高。prompt 文案、prompt 拼装、LLM 调用、模板版本写入混在一个文件，导致阅读主流程时需要跨过大段文案，Locality 不够集中。

## 上下游影响

本次只改变 package 内文件布局，不改变调用链、请求响应结构、数据库结构或外部 Adapter。上下游行为应保持不变。
