# 03 方案设计：V2 单一 LOD 范式 + G6 兜底通道清晰边界

## 文档信息

- Task ID: 202605160047-graph-lod-unification
- 日期: 2026-05-16
- 负责人: utm
- 等级: A 级（多文件改动 + UX 概念整合）

## 背景与决策

上次任务（202605152221-graph-react-flow-migration）把画布从 G6 迁到 React Flow + LOD 范式，引入了 LayerTabs / Container 折叠。但旧的 City/District/Building 切换器 (ZoomLevelSwitcher) **没被清理**——在 V2 模式下仍然渲染在 header 里，点了完全无反应（`graphRendererRef.current` 是 G6 ref，V2 下空指针），silent failure。

跟用户对齐后，**选择方案 C：一套 LOD + 兜出**：

- V2 引擎下：只剩 LayerTabs（Scope）+ Breadcrumb（路径） + Container 折叠展开（自然导航）。**完全删除独立的"档位/密度"切换器概念**。
- G6 兜底通道 (`?engine=g6`)：保留所有现有切换器 + 深度功能（Snapshot Diff / CFG / 热力图 / Bookmark / Insights / Analysis）。

## 最终 UX（V2 模式）

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Knowledge Graph Explorer / go-etcd-v3.5.16     [538 nodes] [853 edges] …│  ← header 不再有 City/District/Building
├──────────────────────────────────────────────────────────────────────────┤
│ 🏛️ Architecture  ›  📦 API Layer                          [⊞ Expand all] │  ← Breadcrumb + 全部展开/折叠按钮
├──────────────────────────────────────────────────────────────────────────┤
│ LAYERS (5)  Overview  •API Layer 29  •Data Layer 25  …                  │
├──────────────────────────────────────────────────────────────────────────┤
│ [google 13]  [github 3 ▾]  [go 13]                                       │
│                          ───── 画布 ─────                                │
└──────────────────────────────────────────────────────────────────────────┘
```

用户认知路径（线性、无歧义）：
1. 默认 Overview = 5 个 LayerCluster 大盒子
2. 点 LayerCluster 或 LayerTab → 进 Layer，面包屑变 `Architecture › API Layer`
3. Layer Detail 下看 N 个 Container 折叠态
4. 点 Container → 展开/折叠
5. 点 CustomNode → Sidebar.NodeInfo
6. 点面包屑任一段 → 一键回上层
7. 想批量操作 → 右上 [⊞ Expand all] / [⊟ Collapse all]

## 变更点清单

| 类型 | 变更点 | 文件 |
| --- | --- | --- |
| 修改 | ZoomLevelSwitcher 包在 `engine === 'g6' &&` 条件下 | page.tsx |
| 新增 | V2 模式下渲染 GraphBreadcrumb（已有组件，复用）+ Layer Detail 模式下加全部展开/折叠按钮 | page.tsx |
| 修改 | V2 模式下 currentZoom / zoomLevel 相关副作用不触发（已有 `if (colorMode === 'city') return`，但 V2 跟 colorMode 无关）—— 加一层 `if (engine !== 'g6') return` 双保险 | page.tsx |
| 新增 | BreadcrumbItem 不修改类型（V2 用 cast 绕开 ViewLevel 字段，不污染既有 G6 类型）| page.tsx |
| 文档 | 03-design.md + 05-delivery.md + screenshots/ | docs/change/ |

## 兼容性

- `?engine=g6`：100% 不变。ZoomLevelSwitcher / cityRenderData / handleZoomLevelChange / showHierarchicalView 等所有代码原样保留
- V2 模式下用户体验：清爽单一 LOD 范式，跟原型 Understand-Anything 一致
- ?legacy=1 仍然生效（亮色主题强制）

## 回滚

`git revert` 本 commit 即可。`engine === 'g6'` 兜底通道仍可访问全部旧功能。

## 验证

- chromium 截图 V2 模式 header：无 ZoomLevelSwitcher
- chromium 截图 V2 Overview：Breadcrumb 显示 `Architecture`
- chromium 截图 V2 进入 Layer：Breadcrumb 显示 `Architecture › API Layer` + Expand all 按钮
- chromium 截图 ?engine=g6：ZoomLevelSwitcher 仍然显示
