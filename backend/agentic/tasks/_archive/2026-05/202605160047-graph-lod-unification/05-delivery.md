# 05 交付总结：V2 单一 LOD 范式

- Task ID: 202605160047-graph-lod-unification
- 日期: 2026-05-16

## 改了什么

V2 React Flow 引擎下取消独立的"密度切换器"概念，统一到 LayerTabs (Scope)
+ Breadcrumb (路径) + Container 折叠展开 (自然导航)。G6 兜底通道
(?engine=g6) 100% 不动，保留所有现有切换器与深度功能。

## 改了哪些文件

- `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`
  - ZoomLevelSwitcher 包在 `engine === 'g6' &&` 条件下
  - 新增 v2BreadcrumbItems / v2ActiveLayerContainerIds / v2AllExpanded 派生 + handleToggleExpandAll callback
  - V2 块内 LayerTabs 上方新增 Breadcrumb + Expand all/Collapse all 按钮（inline 渲染，避免与 GraphBreadcrumb 组件的 nav 边框冲突）
  - 新 import: LAYER_DEFS / groupByLayer / deriveContainers / ChevronsDownUp / ChevronsUpDown / ChevronRight

## 闭环验证

| 项 | 状态 | 证据 |
| --- | --- | --- |
| V2 默认 Overview header 干净 | ✅ | screenshots/v2-overview-clean.png：无 ZoomLevelSwitcher，多了 🏛️ Architecture |
| V2 进 Layer Detail | ✅ | screenshots/v2-layer-with-breadcrumb-and-expand-all.png：面包屑 🏛️ Architecture › 📦 API Layer + 右上 Expand all |
| ?engine=g6 兜底通道未受影响 | ✅ | screenshots/g6-fallback-preserved.png：City/District/Building 仍显示（黄底 City 高亮）|

## 已知限制

- v2ActiveLayerContainerIds 用 gs.version 作为重计算信号，复用了 useGraphState 的脏数据 generation
- "Expand all" 按钮当前一键展开当前 Layer 全部 container；想做"展开后 N 节点过多自动 dim"等优化留 P5+
- 长期可考虑把 V2 / G6 引擎选择从 ?engine=URL 升级到 ThemePicker dropdown 旁的下拉

## 回滚

`git revert` 本 commit 即可。G6 兜底通道在回滚后继续工作。
