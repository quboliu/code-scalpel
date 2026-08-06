# 02 现状分析

## 问题（用户截图标注）

doc-collections Articles 合并网格里：codeset 卡（CodesetFileCard）只有 标题+来源徽标+footer，中间大片留空；doc 卡（DocCard）有 摘要+多标签+Paradigm，明显更高。同网格 `h-full` 拉伸下 codeset 卡空洞放大，密度不统一、廉价。

## 文件

`web/app/src/app/(dashboard)/doc-collections/page.tsx`（单文件 ~1390 行）。

## 现状结构

- 主组件 state：activeTags / search / sourceFilter / viewMode；标签筛选与来源筛选是顶部下拉（tagMenuOpen/Source DropdownMenu）。
- 吸顶工具条：TabsList + 搜索 + 标签▾ + 来源▾ + grid/list + 新建（一行）。
- `feed` memo：内置 doc + codeset 文件合并，按置顶 + updated_at 排。
- DocCard（功能富）：图标块+标题、摘要、标签 pills（≤5）、DocumentParadigmControl（整块）、metadata footer；置顶角标、右上 ⋮ 菜单、hover markdown 预览。
- CodesetFileCard：图标块+标题、来源徽标行、footer（无描述槽 → 留空）。

## codesets 参照（用户认可的设计语言）

左侧 facet 边栏（FacetGroup/FacetItem 多选+计数+色点）+ 主区（搜索+排序 DropdownMenu+grid/list）+ 已选 FilterChip + 清除全部 + 窄屏折叠。

## 改造要点

- 卡片统一骨架：图标+标题 / 描述槽（min-h 预留2行）/ chips 行 / mt-auto footer。
- 顶部 Tags/Source 下拉 → 左侧 facet 边栏；新增排序 state + 下拉。
- 保留 DocCard 全部功能。
