# 02 现状分析 —— V2 Insights 面板

## 文档信息

- Task ID: 202605161005-graph-v2-insights
- 日期: 2026-05-16

## 后端 API（已就位）

`web/app/src/lib/api.ts:1313`：

```ts
graph.insights: (projectId) =>
    fetchApi<GraphInsights>(`/projects/${projectId}/graph/insights`)
```

`GraphInsights` 类型（`api.ts:149`）：

```ts
interface GraphInsights {
    summary: GraphInsightsSummary;          // packages/functions/methods/calls/references/reads/writes
    hot_libraries: GraphHotspotItem[];
    hot_packages: GraphHotspotItem[];
    hot_files: GraphHotspotItem[];
    hot_functions: GraphHotspotItem[];
    cross_package_calls: GraphCallPairItem[];
    entry_functions: GraphHotspotItem[];
    cyclic_packages: GraphCycleItem[];
}
```

`GraphHotspotItem` 字段：`id?, name, qualified_name?, file?, node_type?, entity_count, incoming_calls, outgoing_calls, references, score`。

## _legacy/ 的实现作为产品形态参照（仅参照、不复用）

`_legacy/components/GraphStatsSidebar.tsx` 的 InsightsContent 子组件（line 220+）展示了：summary metric grid + 5 个 hotspot section + 跨包调用 + 循环。整体形态符合需求，但耦合 G6 风格的 `GraphStatsSection`/`InsightsContent` 实现，搬过来不如重写干净。

## V2 现有抽屉范式

V2GraphPage.tsx 已有 4 个浮层（BookmarkPanel / AnalysisPanel / PathFinderPanel / GraphExplainPanel），共用模式：

- 一个 boolean state 控制开关
- toolbar 一个 icon button 切换
- render 块通过链式 `!explainOpen && !bookmarkPanelOpen && ... && xxxOpen` 确保互斥
- Esc handler 在 shortcuts 数组里按优先级关闭
- aside 容器是 `w-XXX shrink-0` flex column + `min-h-0 flex-1 overflow-y-auto` 滚动 body

Insights 完全可以复用这个范式。

## 可复用的 jump 链路

`handleSearchSelect(node: KGNode)` 已经包含完整的 V2 LOD 跳转能力（切 layer → 展开 container → 高亮 → setDetail）。Insights 的 hotspot item 只给到 name/qualified_name，需要一个"按 name/qname 找 KGNode"的适配 handler（fuzzy match fallback），然后转给 `handleSearchSelect`。

## 数据规模

`go-etcd-v3.5.16` 数据集：summary 显示 18.4k functions / 956.5k calls；hot_functions 等列表 API 返回的 top-N 项是后端排序的有限集合（实测 5 项左右）。所以 panel 列表不会无限增长，但要做大数字格式化（18.4k 而不是 18,400）。
