# 05 交付总结与闭环

## 任务

`/codesets` 三点优化：卡片提质感（借鉴 GitHub/HF）、新增列表视图切换、增加 facet 筛选。用户选定：左侧 facet 边栏（HF 风）+ GitHub 仓库型卡片。

## 变更（仅 `web/app/src/app/(dashboard)/codesets/page.tsx`，整页重写）

- 去 `CARD_GRADIENTS` 彩虹顶条与 `langEmoji`；新增 `langColor`（GitHub linguist 配色）。
- GitHub repo 风网格卡 `CodesetCard` + GitHub Trending 行式 `CodesetRow`；grid/list 切换（localStorage `codesets.view`）。
- HF 风左侧 facet 边栏：语言 / 可见性 / 来源 三组多选（手写 checkbox `FacetItem` + 计数 + 语言色点/图标），`FacetGroup` 分组；窄屏折叠面板（`SlidersHorizontal` 按钮）。
- 主区工具条：搜索 + 排序下拉（最近更新/创建/名称 A-Z/Z-A）+ grid/list 切换。
- 已选 facet 以可移除 `FilterChip` 展示 + 清除全部。
- 前端过滤 + 排序（数据量小）；保留失败/空/加载态、New 入口、详情路由。

## 闭环验收

- ✅ 卡片无彩虹、GitHub repo 风、语言色点、SVG 图标（live `gradientBands=0`、`langDots=14`）。
- ✅ grid/list 切换可用且持久；list 为 GitHub Trending 行式。
- ✅ facet 三组多选过滤正确（python→1/7）、计数 + chip + 清除全部。
- ✅ 排序下拉可用；tsc 0 错、next build 通过、console error=0；桌面/窄屏布局均可用。

## 状态

已闭环。

## 说明

- 因 `Project` 字段有限（无 stars/downloads/tags），未杜撰这些 facet/排序维度；现有 facet 基于真实字段（语言/可见性/来源）。如后端后续补充字段，可再扩 facet。
- 本次在 `main` 直接完成（单页、与本会话其它 UI 改动一致），未拆 worktree。
