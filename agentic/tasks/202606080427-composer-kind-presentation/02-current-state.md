# 02 现状分析

## 当前实现

相关文件：

- `web/app/src/components/composer/referencePresentation.tsx`
  - 提供 `referenceKindLabel`、`referenceKindDescription`、`referenceKindTone`、`referenceKindIcon`、`candidateSubtitle`、`isRenderableDiagramEngine`。
  - 已经集中了一部分 kind 原子规则。
- `web/app/src/components/composer/BrowseModal.tsx`
  - sidebar 同时调用 label、description、icon。
  - list row 调用 icon 和 subtitle。
  - preview 由外部传入 kind label/icon。
- `web/app/src/components/composer/MentionPopover.tsx`
  - reference row 同时调用 icon、label、subtitle。
- `web/app/src/__tests__/components/composer-reference-presentation.test.tsx`
  - 已覆盖原子函数，但未覆盖一个完整 kind presentation model。

## 架构摩擦

`referencePresentation.tsx` 已经存在，但它现在像一组散函数。按 deletion test，如果删除它，复杂度会重新散回各 UI；这说明 Module 方向是对的。但现在调用方仍要知道“一个 kind 展示需要 label + description + icon + tone”的组合规则，Module 深度不够。

当前摩擦：

- `BrowseModal` 与 `MentionPopover` 都需要多次查询同一个 kind 的 presentation 信息。
- kind 展示的 Interface 是多个函数，调用方拼装成本接近实现成本。
- 后续新增 `ReferenceKind` 或调整展示 fallback 时，需要检查多个 UI 调用点。

## 上下游影响

- 上游：各 surface registry 仍负责注入本地化 label 和可选 icon。
- 中游：`referencePresentation` 应把 registry + fallback 规则组合成单个 presentation model。
- 下游：`BrowseModal` / `MentionPopover` 只消费 presentation model，不直接拼装 kind 展示规则。

## ADR 约束

ADR 0015 要求 Composer 是单一共享组件，菜单由注册表注入。kind presentation 的收敛不应把某个 surface 的文案、fetcher 或过滤规则写死到 Composer。
