# 现状分析

## 当前实现位置

- `pkg/api/doccreation/distill.go`
  - `DistillParadigm`
  - `ParadigmTurn`
  - `refineParadigmTurn`
  - `distillSourceDocuments`
  - `distillParadigmCandidateFromDocuments`
  - `completeParadigmCandidate`
  - LLM completion helper
  - 模板版本持久化 helper
- `pkg/api/doccreation/distill_prompts.go` 已承载 prompt 构造。
- `pkg/api/doccreation/distill_output.go` 已承载 LLM output 归一化。
- `pkg/api/doccreation/distill_auto_select.go` 已承载自动选源。
- `pkg/api/doccreation/distill_test.go` 覆盖新模板创建、目标模板追加版本、空输出不落库、Paradigm turn 不写库等行为。

## 关键路径

1. `DistillParadigm` 读取源 Document。
2. 可选校验目标模板是否可变。
3. 调用 LLM 生成候选范式。
4. 归一化候选范式 JSON。
5. 在事务中：
   - 若目标模板存在：追加 `version_no+1` 版本，不改 default。
   - 若无目标模板：创建私有模板和 v1，并设置 default version。
6. 返回 `DistillParadigmResult`。

## 领域约定

`CONTEXT.md` 和 ADR 0011 明确：

- 写作范式是高层写作方法论，不是产品 Skill。
- 蒸馏从已有 Document 的抽取内容提炼范式。
- 蒸馏只读源文章，产出候选模板版本，绝不自动改动源文章绑定。
- `sample_context` 用作蒸馏溯源。

## 当前问题

`DistillParadigm` 的 Interface 是“蒸馏并产出范式版本”，但 Implementation 同时包含：

- 源 Document 读取
- LLM 候选生成
- 候选 JSON 归一化
- sample context 构造
- 模板 / 版本事务写入

按 deletion test，如果删除持久化逻辑，复杂度不会消失，而会回到主流程、测试和模板生命周期路径。它是值得独立的内部 Module。拆出后，`distill.go` 的 locality 会偏向蒸馏编排和候选生成，`distill_persistence.go` 的 locality 会偏向版本写入和可变模板校验。

## 上下游影响

- Handler 和 DTO 不需要变化。
- `paradigm.go` 与 `paradigm_publish.go` 仍使用同名 `findMutableTemplate`。
- 现有测试应覆盖持久化行为是否保持。
