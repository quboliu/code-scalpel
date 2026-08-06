# 05 交付总结

## 文档信息

- Task ID: 202606190123-ua-cards-symbol-reveal-detail-level
- 需求标题: UA Cards 符号 reveal 自动提升详情层级
- 日期: 2026-06-19
- 负责人: Codex

## 交付状态

已完成并部署到 3000。

## 交付内容

- 新增 `shouldPromoteRevealToSymbolDetailLevel()`，明确“只有 symbol selection 需要自动提升到 symbol detail level”的规则。
- 在 `CardsGraphView` 增加统一 reveal wrapper：
  - `revealSelectionWithDetail()`
  - `revealNodeWithDetail()`
- 搜索结果、侧栏 reveal、domain canvas reveal、pathfinder reveal 均改为走统一 wrapper。
- 保留 `visibleNodeIds` 清空保护，不用删除保护逻辑来掩盖状态不一致。
- 补充 detail level 单测，覆盖 symbol/file/package/null 的提升规则。

## 闭环结论

本轮需求已闭环：目标测试、lint、typecheck、build、3000 部署和真实页面 rendered symbol 搜索 reveal 冒烟均通过。修复后，搜索 `client` 并点击 `StructClient` 会自动切到 symbol detail level，右侧显示 symbol InfoPanel，不再回到项目概览。
