# 现状分析

## 当前实现位置

`distill.go` 当前包含：

- Distillation prompt 常量和 schema 常量。
- `DistillParadigm` 主流程。
- `ParadigmTurn`、refine 与 auto-select 流程。
- LLM 调用 helper。
- LLM 输出归一化 helper。
- 自动选材 prompt / parse / filter helper。
- Template version 写入与 mutable template 查询 helper。
- Distillation source prompt 构建 helper。
- UUID、截断、fallback 文本等通用 helper。

本次关注的输出归一化 helper 位于 `completeRawLLMWithModel` 和 `buildParadigmRefineUserPrompt` 之间。

## 调用链

- `completeParadigmCandidate` 调用 `stripMarkdownFence`、`tryNormalizeLLMParadigm` 和 `invalidParadigmOutputError`。
- `parseParadigmAutoSelectOutput` 调用 `invalidParadigmOutputError`。
- `DistillParadigm` 使用 `emptyParadigmDoc`。
- `summary.go` 也复用 `stripMarkdownFence` 清理摘要 LLM 输出。

## 相关测试

`distill_test.go` 覆盖：

- Distillation 成功创建 private template。
- 更新已有 template 时创建下一版。
- 空 markdown 输出拒绝落库。
- ParadigmTurn source distill / refine / auto-select。
- 空 markdown turn 输出拒绝。

`summary_test.go` 间接覆盖 `stripMarkdownFence` 在摘要 fallback 路径中的共享行为。

## 领域语境

`CONTEXT.md` 与 ADR 0011 明确 Distillation 是从已有 Document 的抽取与正文中提炼模板（写作范式）的过程。ADR 0011 R4 明确范式本质是带固定 schema 的 markdown，而不是 JSON 表单优先。本次只移动“如何接受或拒绝 LLM 输出”的 implementation，不改变范式语义。

## 已知问题

输出归一化 helper 和主流程混在一起，导致读者理解 Distillation orchestration 时必须跨过一组低层字符串处理函数。该组 helper 没有外部 seam，但具备稳定的内部 Interface。

## 影响上下游

Go 同 package 文件移动不会改变调用方式。只要 imports 正确，`DistillParadigm`、`ParadigmTurn` 和 `summary.go` 继续调用同名 helper。

## 架构判断

本切片是 locality 优化，不是新的 seam。按“一个 adapter = hypothetical seam”原则，不引入新的 Interface / Adapter。
