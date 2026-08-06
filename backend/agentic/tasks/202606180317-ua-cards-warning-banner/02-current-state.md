# 02 现状分析

## UA 参考实现

UA 的 `WarningBanner.tsx` 接收 `GraphIssue[]`：

- `fatal`
- `dropped`
- `auto-corrected`

它默认收起，只显示摘要；点击展开后按级别分组展示；可以复制 issue 文本。UA 在 `App.tsx` 和 `MobileLayout.tsx` 中把 graph validation issues 与 layout issues 合并后放在搜索栏和主内容之间。

## Cards 当前实现

- `CardsGraphView.tsx` 结构为 Header → SearchBar → Main(GraphCanvas + Sidebar)。
- `buildUaCardsModel` 会从 `MapGeoJSON` 派生 package/file/symbol/relation 和 React Flow slice。
- 构建过程里存在静默跳过：
  - `relEdge` 端点不存在时直接 `continue`。
  - 关系投影不到文件节点时直接 `continue`。
  - overview ELK 布局失败时仅 `console.error`，随后 fallback。
- `CardsGraphModel` 当前没有 `issues` 字段。
- Locale 没有 warning banner 文案。
- CSS 没有 warning banner 样式。

## 关键路径

1. `CardsGraphPage` 拉取 geojson。
2. `buildUaCardsModel(data)` 构建 Cards model。
3. `CardsGraphView` 根据 model 渲染 Header、SearchBar、GraphCanvas、Sidebar。
4. 当前没有任何模型诊断展示入口。

## 已知问题

- 数据被静默丢弃后，用户看不到原因。
- 布局失败 fallback 会污染 console error，且 UI 不提示用户已经回退。
- 后续做 UA 全量功能时，缺少统一 issue 类型会继续把 warning 分散到各组件。

## 上下游影响

- 上游：Map GeoJSON 数据生产链路可能产生端点缺失或字段缺失。
- 下游：Cards 画布、搜索、路径查找、侧栏均依赖同一 Cards model；诊断只读，不应改变这些行为。
