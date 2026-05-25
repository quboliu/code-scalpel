# 需求分析

## 背景
Graph DB 首页选择项目的逻辑与 Codesets 重复。应重构为统一的图数据库工作台，顶部有 Codeset 下拉选择器。

## 目标
1. `/graph-db` 直接进入功能区，无需先选项目
2. 顶部 Codeset 下拉选择器（带搜索）
3. 功能 tab 切换（Explorer、Catalog、Query、QA、Insights）
4. 参考 Neo4j Browser 设计：查询编辑器为核心，多视图结果展示

## 实施方案
- `/graph-db/page.tsx` 重写为统一主页面，包含 codeset 选择器 + tab 内容
- 保留 `[codesetId]` 子路由页面（各 tab 的内容组件），但在主页面中用 URL 参数选择 codeset
- 或者更简单：主页面用 state 管理 codeset 选择和 tab 切换，直接内联内容

## 验收标准
- `/graph-db` 一进去就是功能区
- 下拉框选择 codeset 后各 tab 功能可用
- 无项目选择卡片页面
