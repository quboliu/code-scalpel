# 01 需求分析 —— V2 Insights 面板

## 文档信息

- Task ID: 202605161005-graph-v2-insights
- 任务等级: A 级（常规任务）
- 日期: 2026-05-16
- 隶属阶段: 阶段 B（被砍功能 V2 化重做）—— B6（阶段 B 收尾）

## 需求背景

阶段 B 的 B1–B5 已经把 Search 跳转 / Bookmark / 6 种 Analysis / PathFinder / 右键菜单都按 V2 范式重做完成。`_legacy/` 里还有最后一个有价值的功能：`GraphStatsSidebar` 里的 Insights 区段——展示项目级图谱概览 + 高度数节点 / 热点库 / 入口函数 / 跨包调用 / 循环依赖 排行。这是一个"项目体检"视角，能帮用户一眼看出 codebase 的热点和坏味道，没有它 V2 就少了一个完整的探索入口。

本条 B6 把这个能力按 V2 范式重做到 `_v2/` 里，作为阶段 B 的最后一项。

## 目标

- 在 V2 顶栏增加一个 Insights 切换按钮
- 点击后右侧滑出一个抽屉面板，展示：
  1. Summary：7 项项目级指标（packages / functions / methods / calls / references / reads / writes）
  2. 5 个热点排行（Hot Libraries / Hot Packages / Hot Files / Hot Functions / Entry Functions）
  3. Cross-package Calls：跨包调用对
  4. Cyclic Packages：循环依赖对
- 每个 hotspot item 可点击 → 跳转到对应节点（focus）
- 与其他抽屉（Bookmark / Analysis / PathFinder / Explain）互斥显示

## 非目标

- 不修改 G6 / _legacy/ 任何代码
- 不做 Insight Drilldown（点击某个 hotspot 进入二级钻取视图）—— `api.graph.insightDrilldown` 留待将来需要再加
- 不做 Insights 的 chart / 可视化图，单纯列表呈现已经覆盖核心价值

## 输入输出

- 输入：`projectId`，通过 `api.graph.insights(projectId)` 拉取 `GraphInsights` 数据
- 输出：右抽屉浮层；hotspot 行点击触发 `handleSearchSelect(node)` 切到节点

## 影响范围

- 新增：`_v2/components/InsightsPanel.tsx`
- 改造：`_v2/V2GraphPage.tsx`（导入、state、toolbar 按钮、Esc 链、render block、jump-by-name 适配 handler）
- 不影响：_legacy/ 任何文件、page.tsx 调度层、后端 API

## 约束条件

- 禁止跨进入 _legacy/
- 复用现有 `useQuery` + `api.graph.insights` 接口，不新增 API
- jump 行为必须复用 V2 现有的 `handleSearchSelect`（自动展开 layer + container + 高亮），不重新实现一套
- 与 Bookmark / Analysis / PathFinder 抽屉互斥（按现有 panel-stacking 范式）

## 风险点

- Insights API 返回的 entity（函数/包/文件名）跟图谱 KGNode 不一定一一对应 —— 需要 fuzzy 匹配 fallback（qname 精确 → qname endsWith → label 精确 → label contains），找不到时打 warn 而不是 throw
- Summary 数字可能非常大（如 956k Calls），需要 `formatNum` 缩写（k/M）防止溢出 cell

## 验收标准

- V2 顶栏出现 BarChart3 图标按钮，title "Graph Insights"/"图谱洞察"
- 点击展开右抽屉，header 显示 "Graph Insights" + X 按钮
- Summary 显示 7 个指标 cell，数字格式化（如 18.4k）
- 7 个 section header 全部可折叠（点击展开/收起）
- 至少 Hot Functions 等 hotspot section 内能列出 items 并显示 #序号 + 名字 + qname + in/out/refs/score
- 点击 item 不报错，触发 jump
- Esc 优先关闭顺序合理（在 Bookmark 之前，在 PathFinder 之后）
- build pass + chromium 症状级验证截图
