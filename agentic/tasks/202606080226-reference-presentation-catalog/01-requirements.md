# 01 需求分析：Reference Presentation Catalog

## 背景

上一任务已把 Composer `@` 候选的 fetch 与 normalise 收敛到 Candidate Catalog。当前剩余浅层在展示侧：`BrowseModal`、`MentionPopover`、`ReferenceTray` 分别维护 `ReferenceKind` 的 label、icon fallback、description、chip tone、候选 subtitle、可渲染图引擎判断等 presentation 规则。

按照 ADR 0015，Composer 是全站聊天对话框共用的一等 Module，`@` 引用的用户可见 chip 与候选浮层应保持一致。现在这些规则分散在多个 Adapter 里，后续新增 `ReferenceKind` 时容易漏改。

## 目标

- 新增共享 Reference Presentation Catalog Module，集中 Composer `@` kind 的展示规则。
- 让 `BrowseModal`、`MentionPopover`、`ReferenceTray` 复用同一套 presentation helper。
- 保持现有 UI 行为与文案不变，只提升 locality 与测试 surface。
- 增加聚焦单测，覆盖 kind description、chip tone、candidate subtitle、图引擎可渲染判断。

## 非目标

- 不改候选 fetch / normalise；Candidate Catalog 已在上一任务完成。
- 不改 `ComposerRegistry` 公共接口。
- 不改后端 resolver、权限语义、结构化引用 payload。
- 不做视觉重设计，不新增交互。
- 不把 advisor 历史消息 metadata chip 一并纳入；本轮只处理共享 Composer 的输入侧 presentation。

## 用户故事

- 作为维护者，我希望新增一个 `ReferenceKind` 时只在一个 presentation Module 补 fallback icon、description、tone 和 subtitle 规则。
- 作为维护者，我希望 BrowseModal 与 MentionPopover 对同一候选展示同样的 subtitle 规则，避免一个显示 engine、另一个显示 tags。
- 作为使用者，我希望 `@` 候选浮层、浏览全部模态、已选 chip 对同类资源的视觉含义一致。

## 输入输出

- 输入：`BrowseModal.tsx`、`MentionPopover.tsx`、`ReferenceTray.tsx` 当前展示规则，ADR 0015 对候选浮层、浏览全部、托盘 chip 的要求。
- 输出：共享 presentation Module、瘦身后的三个展示 Adapter、聚焦测试、验证与交付文档。

## 影响范围

- `web/app/src/components/composer/BrowseModal.tsx`
- `web/app/src/components/composer/MentionPopover.tsx`
- `web/app/src/components/composer/ReferenceTray.tsx`
- `web/app/src/components/composer/referencePresentation.tsx`
- `web/app/src/components/composer/index.ts`
- `web/app/src/__tests__/components/*`

## 约束

- `ReferenceKindConfig.icon` 仍然优先于 fallback icon。
- 现有 hard-coded kind description 文案保持不变。
- `diagram_set` 源码预览仍只对已支持的图引擎走 `GraphRenderer`。
- `ReferenceTray` chip tone 保持现有颜色语义。

## 风险

- icon fallback 集中后若没有保留 registry icon 优先级，surface 自定义图标可能丢失。
- subtitle 规则集中后若顺序变化，候选列表的紧凑预览可能轻微漂移。
- `GraphEngine` 类型若被 presentation Module 错误引入运行时代码，可能扩大 bundle 依赖；应使用 type import。

## 验收标准

- `BrowseModal`、`MentionPopover`、`ReferenceTray` 不再各自维护重复 kind presentation 规则。
- presentation helper 有单测覆盖。
- 既有 BrowseModal / candidate 测试通过。
- `cd web/app && npx tsc --noEmit` 通过。
- `git diff --check` 通过。
