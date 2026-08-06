# 现状分析

## 已完成分支

- `feat/ua-cards-louvain-containers`：升级 container fallback 为 Louvain 社区发现。
- `feat/ua-cards-file-explorer-active-search`：文件浏览器支持当前文件高亮、自动展开、搜索过滤。
- `feat/ua-cards-knowledge-panel-relations`：Knowledge 面板展示关系分组和可点击 reveal。

## 风险点

- Files 与 Knowledge 都修改 `CardsSidebar.tsx`、`cards.module.css`、`locales.ts`。
- Knowledge 修改 `CardsGraphView.tsx`，属于 Cards 状态中枢。
- 本地 `main` 有 4 个历史无关脏文件，不能混入本轮提交。

