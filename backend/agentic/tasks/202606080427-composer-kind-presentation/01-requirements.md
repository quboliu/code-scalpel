# 01 需求分析

## 背景

Composer 的 `@` 引用机制已经有共享的 `referencePresentation.tsx`，用于集中 `ReferenceKind` 的 label、description、icon、tone、subtitle 与可渲染图引擎判断。但 `BrowseModal` 与 `MentionPopover` 仍各自拼装 kind 展示所需的多项数据：

- `BrowseModal` sidebar、列表、preview header 分别调用 label、icon、description。
- `MentionPopover` row 里分别调用 icon、label、subtitle。
- 两处调用方都需要知道同一个 kind 的展示材料怎么组合，presentation Module 仍偏浅。

按照 ADR 0015，Composer 应由单一共享组件和注册表驱动，`@` 候选的 kind 展示规则应尽量集中，避免各表面和两级选择器漂移。

## 目标

- 收敛 `BrowseModal` / `MentionPopover` 的 kind presentation 规则。
- 让调用方通过一个更深的 presentation helper 一次取得 kind label、description、icon、tone。
- 保留现有视觉、交互与结构化 `@` 负载不变。
- 补充测试覆盖新的集中 helper。

## 非目标

- 不改 `ReferenceKind` 字符串。
- 不改候选 fetcher、API、后端 resolver。
- 不改 Composer 的键盘导航、选择逻辑、BrowseModal 布局。
- 不改 i18n 文案来源。
- 不引入新的 UI 框架或设计系统。

## 用户故事

- 作为维护者，我希望新增或调整一种 `@` 引用 kind 时，主要修改 `referencePresentation`，不用分别理解 `BrowseModal` 与 `MentionPopover` 的拼装细节。
- 作为后续开发者，我希望 inline 浮层和浏览模态对同一 kind 的 label、icon、description 规则保持一致。

## 输入输出

- 输入：`ReferenceKindConfig[]`、`ReferenceKind`、候选 `CandidateItem`。
- 输出：展示用的 kind presentation model，包括 label、description、icon、tone，以及候选 subtitle。

## 影响范围

- `web/app/src/components/composer/referencePresentation.tsx`
- `web/app/src/components/composer/BrowseModal.tsx`
- `web/app/src/components/composer/MentionPopover.tsx`
- `web/app/src/__tests__/components/composer-reference-presentation.test.tsx`
- 任务文档。

## 风险

- 如果 icon className 处理不当，调用方可能失去原有尺寸和颜色。
- 如果 label fallback 改变，未注册 kind 的展示可能变动。
- 如果 helper 过度包 UI，反而会让 presentation Module 变浅且难复用。

## 验收标准

- `BrowseModal` 与 `MentionPopover` 使用共享 kind presentation helper。
- 现有测试通过。
- 新增或更新测试覆盖集中 helper 的 label、description、icon、tone 与 subtitle。
- 前端测试通过。
- 变更后按用户要求重建前端容器并做前端可达验证。
