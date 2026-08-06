# 02 现状分析：Reference Presentation Catalog

## 当前实现位置

- `web/app/src/components/composer/BrowseModal.tsx`
  - 本地 `kindFallbackIcon(kind)`。
  - 本地 `kindDescription(kind)`。
  - 本地 `isRenderableDiagramEngine(engine)` 与 `RENDERABLE_DIAGRAM_ENGINES`。
  - 列表行本地计算 `sub = meta.sub ?? meta.engine`。
- `web/app/src/components/composer/MentionPopover.tsx`
  - 本地 `kindLabel` 与 `kindIcon`。
  - 列表行本地计算 `sub = meta.sub ?? meta.engine ?? tags`。
- `web/app/src/components/composer/ReferenceTray.tsx`
  - 本地 `TONE` 映射。
  - 本地 `iconFor`。

## 关键路径

1. surface registry 提供 `ReferenceKindConfig[]`，含 kind、label、icon、fetch。
2. `Composer` 把 registry 传给 `MentionPopover`、`BrowseModal`、`ReferenceTray`。
3. 三个 Adapter 各自解释 kind 并渲染候选或 chip。

## 已知问题

- `BrowseModal` 与 `MentionPopover` 的 subtitle 规则不一致：前者只取 `sub ?? engine`，后者额外 fallback 到 tags。
- `BrowseModal` 与 `ReferenceTray` 的 fallback icon / tone 规则分离，新增 kind 时需要跨文件补齐。
- `BrowseModal` 导出 `isRenderableDiagramEngine`，但它本质是 Composer reference preview 的 presentation policy，不应藏在模态实现中。
- kind description 属于 presentation policy，却内联在 `BrowseModal`。

## 删除测试

若删除一个集中 presentation Module：

- icon fallback 会回到 `BrowseModal`。
- label/icon 解析会回到 `MentionPopover`。
- chip tone 会回到 `ReferenceTray`。
- renderable diagram engine policy 会回到 `BrowseModal`。

复杂度会重新散落到多个 Adapter，因此该 Module 有足够 depth。

## 上下游影响

- 上游：surface registry 仍提供 label/icon，且 icon 必须继续优先。
- 下游：`BrowseModal` 仍负责布局与完整预览；`MentionPopover` 仍负责内联列表；`ReferenceTray` 仍负责 chip 排列。
- 无后端或 API 影响。

## 结论

适合新增 `referencePresentation.tsx`，集中 kind presentation helper。该 Module 不替代三个 UI Adapter，只把重复的 kind policy 从 Adapter 中搬走。
