# 需求分析

## 背景

`pkg/api/doccreation/distill.go` 在拆出 LLM 输出归一化 helper 后仍有 689 行，当前混合 Distillation 主流程、ParadigmTurn、自动选材、prompt 构建、模板写入 helper 和通用小工具。自动选材是 `ParadigmTurn` 的一个完整内部流程：列出候选 Document、构建 catalogue prompt、解析 LLM JSON、过滤可读 Document，再继续蒸馏。

继续把 auto-select implementation 放在 `distill.go` 中，会让 Distillation 主流程和选材流程互相干扰，降低 locality。

## 目标

- 将 Distillation auto-select 相关 implementation 拆入独立文件。
- 保持 `ParadigmTurn` 外部行为、auto-select prompt、候选过滤、空选材 fallback 和 `SelectedSources` 返回行为不变。
- 保持 `documentCatalogueSummary` 作为 `summary.go` fallback 的共享 helper。

## 非目标

- 不修改 LLM prompt 文案。
- 不修改自动选材算法或候选限制。
- 不调整 `listSourceDocumentsRaw` 查询。
- 不新增 repository / adapter seam。
- 不修改 summary 生成策略。

## 用户故事

作为维护者，我希望排查自动选材为何选中或过滤某篇 Document 时，可以直接打开 `distill_auto_select.go`。

作为后续重构执行者，我希望 `distill.go` 更集中于 Distillation 与 ParadigmTurn 编排，以便继续拆 prompt 构建或模板写入 helper。

## 输入输出

- 输入：
  - `docParadigmAutoSelectMaxDocuments`
  - `docParadigmAutoSelectPrompt`
  - `paradigmAutoSelectChoice`
  - `paradigmAutoSelectOutput`
  - `paradigmDocumentCatalogueEntry`
  - `autoSelectParadigmTurn`
  - `noParadigmSourceResponse`
  - `buildParadigmAutoSelectUserPrompt`
  - `documentCatalogueSummary`
  - `parseParadigmAutoSelectOutput`
  - `filterAutoSelectedDocuments`
  - `listParadigmAutoSelectDocuments`
- 输出：新增 `pkg/api/doccreation/distill_auto_select.go`。

## 影响范围

- `pkg/api/doccreation/distill.go`
- `pkg/api/doccreation/distill_auto_select.go`

## 约束

- 只移动 implementation，不改调用点语义。
- `documentCatalogueSummary` 名称和行为保持不变，供 `summary.go` 继续复用。
- 必须执行 `doccreation` 包测试、API / agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 不完整会导致编译失败。
- 若误改 prompt 或 JSON parse，会影响自动选材。
- `documentCatalogueSummary` 被 summary fallback 复用，移动时不能改行为。

## 验收标准

- auto-select implementation 位于 `distill_auto_select.go`。
- `distill.go` 不再包含 auto-select implementation。
- 相关验证命令通过。
