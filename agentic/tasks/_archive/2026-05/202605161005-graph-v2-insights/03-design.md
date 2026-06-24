# 03 方案设计 —— V2 Insights 面板

## 文档信息

- Task ID: 202605161005-graph-v2-insights
- 日期: 2026-05-16

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A. 复用 _legacy/GraphStatsSidebar InsightsContent | 把旧组件 import 到 V2 | 最快 | 破坏物理隔离，硬约束禁止 |
| B. 新写 InsightsPanel + 抽屉范式 | 按 V2 范式重做 | 与 B2/B3/B4/B5 一致 | 代码量较大（~340 行） |
| C. 嵌入 NodeInfo 的 sidebar tab | 不开新抽屉，做成 sidebar 的一个 tab | 不增加按钮 | 与"项目级洞察"语义不匹配（NodeInfo 是节点级） |

**选择 B。** 与阶段 B 其他条目（B2/B3/B4/B5）完全一致的范式选择。

## 最终方案

### 文件级变更

1. 新增 `_v2/components/InsightsPanel.tsx`
   - 子组件：`SummaryGrid`（4 列指标网格，formatNum 大数缩写）
     、`SectionHeader`（可折叠头）、`HotspotSection`（hotspot 列表通用）、`CallPairSection`（跨包调用）、`CycleSection`（循环依赖，amber 警告色）、`Metric`、`formatNum`
   - useState：`openSection: SectionKey`（一次只展开一个 section，summary 永远常驻）
   - useQuery：`['graph-insights-v2', projectId]`，staleTime 60s
   - prop：`projectId, onJumpByName, onClose, locale`
   - 错误 / loading / 空状态全部覆盖

2. 改 `_v2/V2GraphPage.tsx`
   - imports：`InsightsPanel`、`BarChart3` icon
   - state：`insightsPanelOpen`
   - handler：`handleJumpByInsightName(name, qname?)`：
     - qname 精确匹配 → qname endsWith → label 精确 → label includes
     - 找到则 `handleSearchSelect(node)`，找不到打 warn
   - JSX：toolbar 在 PathFinder 按钮之后插入 BarChart3 按钮
   - JSX：render 块插在 `!pathFinderOpen && insightsPanelOpen` 位置，并把 sidebar fallback 条件加上 `!insightsPanelOpen`
   - Esc 链：在 pathFinder 之后、bookmark 之前插入 `if (insightsPanelOpen) { setInsightsPanelOpen(false); return }`

### 数据流

```
[用户点 toolbar BarChart3]
  → setInsightsPanelOpen(true)
  → <InsightsPanel> mounts
       useQuery → api.graph.insights(projectId)
       渲染 SummaryGrid + 7 个折叠 section
[用户点 hotspot item]
  → onJumpByName(name, qname?)
  → handleJumpByInsightName → allNodes.find(...) → handleSearchSelect(node)
       自动切 layer + 展开 container + 选中（panel 保持打开）
[用户按 Esc / 点 X]
  → setInsightsPanelOpen(false)
```

### 接口/数据结构/配置变更

- 无后端 API 变更（沿用 `/projects/:id/graph/insights`）
- 无前端类型变更（复用 `GraphInsights / GraphHotspotItem / GraphCallPairItem / GraphCycleItem`）

### 兼容性影响

- 不影响 `?engine=g6` 路径
- 与现有 4 个抽屉的互斥逻辑一致

### 回滚方案

回滚单个 commit 即可。

### 验证方案

1. `next build` 必须通过
2. headless chromium：
   - 登录 → 进 graph → 点 BarChart3 按钮
   - 截图：Insights 抽屉应出现，summary 7 cell + 7 section header
   - 展开 Hot Functions，截图，验证 items count > 0 + 第一项有 #序号 + 名字
   - 点第一项 jump，验证 console 无 error
