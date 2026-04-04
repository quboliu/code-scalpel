# 需求分析

## 需求背景

知识图谱可视化页面（graph/page.tsx）是一个 499 行的单体组件，G6 图谱初始化、状态管理、事件处理、UI 面板逻辑全部耦合在一起。后续需要在 QA 页面（以文查图）、分析结果面板、图表联动等多个场景嵌入图谱渲染，需要一个可复用的图谱组件。

## 目标

1. 抽取 `KGGraphRenderer` — 可复用的 G6 图谱渲染组件
2. 抽取 `useGraphState` — 封装图状态管理（expand/collapse/visibility/stats）
3. 重构 graph/page.tsx 使用新组件，确保现有功能不退化

## 非目标

- 不新增任何用户可见功能
- 不修改后端

## 验收标准

- TypeScript 编译通过
- Next.js 构建通过
- graph 页面所有现有功能正常（搜索、筛选、展开折叠、右键菜单、热力图、CFG、insights）
- `KGGraphRenderer` 可独立导入使用
