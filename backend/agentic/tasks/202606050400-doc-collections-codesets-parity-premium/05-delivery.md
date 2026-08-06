# 05 交付总结与闭环

## 任务

doc-collections 质感廉价 + 截图标注「风格不统一」（codeset 卡空、doc 卡丰富，同网格密度不一致）。按用户选定：统一紧凑卡 + 整体套用 codesets 布局（左侧 facet 边栏 + 列表视图 + 排序）。

## 变更（仅 `web/app/src/app/(dashboard)/doc-collections/page.tsx`）

- 卡片统一骨架：DocCard 与 CodesetFileCard 对齐为 图标+标题 / 描述槽(min-h 预留2行) / chips 行 / mt-auto footer；codeset 用「来自 codeset·项目名」占位填满；doc 标签 ≤3+N、Paradigm 收 compact 进 chips 行 → 等高、无空洞。
- Articles 套 codesets 布局：吸顶条瘦身（仅 Tabs + 新建）；TabsContent 改 `lg:grid-cols-[210px_1fr]`，左侧 `<aside>` facet 边栏（来源 + 标签多选/计数/色点/管理）+ 主区工具条（搜索 + 排序下拉 + grid/list + 窄屏筛选按钮）+ 已选 chip + 清除全部；新增 FacetGroup/FacetItem/FilterChip 组件。
- 新增 sort state（最近更新/创建/字数/名称A-Z），feed 置顶优先后按 sort 排。
- 顶部 Tags/Source 下拉与点外关闭 effect 移除（功能迁入 facet 边栏）。

## 闭环验收

- ✅ 卡片密度统一：live 高度方差仅 10px（195/205），codeset 卡无空洞。
- ✅ 套用 codesets 设计语言：左侧 facet（来源+标签）、grid/list、排序、chip、清除全部、窄屏折叠。
- ✅ DocCard 功能全保留（标签点击/Paradigm/⋮ 菜单/置顶/hover 预览）；codeset 打开/promote 保留。
- ✅ tsc 0 错、next build 通过、console error=0、gradientBands=0。

## 状态

已闭环。全站 codesets ↔ doc-collections 设计语言现已统一。
