# 01 需求分析 —— codesets 画廊提质感 + 列表视图 + facet 筛选

- task-id: `202606050215-codesets-gallery-premium-facets-listview`
- 级别：A（前端单页较大重构）
- 触发来源：用户经 `/ui-ux-pro-max` 提三点：(1) 卡片不够高级，借鉴成功商业产品；(2) 新增列表视图切换，参考 GitHub Trending / HF Models；(3) 增加美观丰富的筛选，参考同上。

## 背景

`/codesets`（Code 项目库）当前卡片顶部有循环 10 套渐变「彩虹色条」+ langEmoji，质感偏低；工具条仅一个搜索框，无筛选、无排序、无列表视图。`Project` 数据字段有限：`id/name/description/visibility/source_type/source_url/language/created_at/updated_at`（**无 stars/downloads/likes/tags**）。

## 用户决策（已选定）

- 筛选布局：**左侧 facet 边栏（HF 风）**。
- Grid 卡片：**GitHub 仓库型**（去彩虹顶条、emoji 换 SVG/语言色点）。

## 目标

1. 卡片提质感：去彩虹顶条与 emoji，改 GitHub repo 卡 —— repo 图标 + 名称（hover 变主色）+ 描述 + 元信息排（GitHub linguist 语言色点 + 来源 + 更新时间）。
2. 新增 grid/list 视图切换（list = GitHub Trending 行式，localStorage 持久）。
3. 左侧 facet 边栏：语言 / 可见性 / 来源 三组多选筛选（带计数 + 语言色点），已选项以可移除 chip 展示；主区顶部加排序下拉（最近更新/最近创建/名称 A-Z/Z-A）+ 搜索 + 视图切换。

## 非目标 / 约束

- 不杜撰不存在的字段（stars/downloads/tags 不做）。
- 不改后端 / `Project` 类型 / API。纯前端展示与过滤（数据量小，前端筛选排序即可）。
- 不引入新依赖；无 checkbox 组件则手写勾选视觉。
- SVG 图标不用 emoji（设计规范）；hover/focus 平滑；语言色点对比达标。
- 响应式：lg+ 侧栏固定列，移动端 facet 收进可展开面板。

## 验收

- live `/codesets`：卡片无彩虹条、GitHub repo 风；grid/list 可切换且持久；左侧 facet 三组可多选、计数正确、已选 chip 可清除；排序可用；console error=0；tsc/next build 通过；窄屏 facet 可用不破版。
