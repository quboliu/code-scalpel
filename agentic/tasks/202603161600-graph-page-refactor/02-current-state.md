# 现状分析：Graph 页面结构

## 当前文件
`web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` — 2,290 行

## 代码结构分区

| 行范围 | 内容 | 行数 |
|--------|------|------|
| 1-12 | 导入 | 12 |
| 14-50 | 类型定义（KGNode, KGEdge, GraphPayload, DrilldownRequest, GraphState） | 37 |
| 52-106 | 样式常量 + 工具函数（NODE_TYPE_STYLES, EDGE_TYPE_STYLES, createGraphState） | 55 |
| 108-186 | 数据处理工具函数（extractPackage, derivePackage, deriveDisplayLabel, shortenLabel） | 79 |
| 188-998 | GraphPage 组件：状态声明 + 数据查询 + 图操作函数 | 811 |
| 999-1014 | 空状态文案计算 | 16 |
| 1015-1127 | JSX：页头 + 工具栏 | 113 |
| 1128-1580 | JSX：左侧栏（统计面板 + Insights 面板） | 453 |
| 1582-1754 | JSX：主图区（容器 + 边详情浮卡 + 图例 + 空状态 + 右键菜单） | 173 |
| 1756-1983 | JSX：右侧栏（节点详情 + Drilldown + 操作 + 热力信息） | 228 |
| 1987-2042 | JSX：CFG 弹窗 | 56 |
| 2044-2290 | CFGCanvas 组件（独立函数组件，Canvas 绘制） | 247 |

## 关键数据流
- `graphStateRef`（useRef）是核心状态容器，多个函数通过闭包引用
- `graphRef`（useRef）持有 G6 图实例
- 图操作函数（expandNode, collapseNode, showNode 等）直接修改 ref 并调用 renderVisibleGraph
- React Query 管理 API 数据（project, graphData, insightsData, profileList, drilldownData）

## 已知问题
- 单文件 2,290 行，远超合理范围
- 样式常量、工具函数、UI 组件混杂
- CFGCanvas 已是独立组件但仍在同一文件
