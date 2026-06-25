# 现状分析

## 当前实现位置

`distill.go` 当前仍包含：

- `DistillParadigm`
- `ParadigmTurn`
- `refineParadigmTurn`
- auto-select flow 和 helper
- LLM 调用 helper
- prompt 构建 helper
- template version 写入 helper
- source prompt 和通用工具

auto-select 相关内容位于 `refineParadigmTurn` 后、`distillSourceDocuments` 前，以及 `buildParadigmRefineUserPrompt` 后的一组 catalogue / parse / filter helper。

## 调用链

`ParadigmTurn` 在 mode 为 `auto` 或当前无范式 markdown 时调用 `autoSelectParadigmTurn`。

`autoSelectParadigmTurn` 调用：

- `listParadigmAutoSelectDocuments`
- `buildParadigmAutoSelectUserPrompt`
- `parseParadigmAutoSelectOutput`
- `filterAutoSelectedDocuments`
- `distillParadigmCandidateFromDocuments`
- `noParadigmSourceResponse`

`documentCatalogueSummary` 也被 `summary.go` 的 `documentDisplaySummary` fallback 复用。

## 相关测试

`distill_test.go` 中的 `TestParadigmTurnAutoSelectsSourcesThenDistills` 覆盖：

- auto-select LLM prompt。
- selected JSON 解析。
- 非 catalogue ID 过滤。
- SelectedSources 返回。
- 之后继续 Distillation。

`summary_test.go` 覆盖 `documentDisplaySummary` fallback 委托 `documentCatalogueSummary`。

## 领域语境

`CONTEXT.md` 明确 Distillation 是从已有 Document 的抽取与正文中提炼模板（写作范式）的过程。源文章选择器和文档摘要服务于选择合适源 Document。auto-select 是这一选材过程的后端辅助，不是 Distillation 落库本身。

## 已知问题

auto-select flow 与 Distillation 主流程混在同一文件中。它不是新的外部 seam，但它具备稳定内部 Interface：输入用户消息与候选 Document catalogue，输出可用于继续蒸馏的 Document 列表和用户可见 selected sources。

## 影响上下游

Go 同 package 文件移动不会改变调用方式。只要 imports 正确，`ParadigmTurn`、`summary.go` 和测试继续调用同名 helper。

## 架构判断

本切片是 locality 优化，不是行为重构。按“一个 adapter = hypothetical seam”原则，不引入新的 Interface / Adapter。
