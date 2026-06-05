# 03 方案设计

整体套用 codesets 设计语言（用户选定）。

## 统一卡片骨架（DocCard 与 CodesetFileCard 完全对齐）

1. 图标块（h-10 w-10）+ 标题（line-clamp-2，pr-7 让位 ⋮）
2. 描述槽 `mt-2.5 line-clamp-2 min-h-[2.25rem]`：doc → framework·summary（空则「暂无摘要」）；codeset → 「来自 codeset · project_name」（占位不留空，等高关键）
3. chips 行 `mt-2.5`：doc → 标签 ≤3 + (+N) + DocumentParadigmControl compact；codeset → codeset 徽标 + file_kind
4. `mt-auto` border-t footer：doc → 更新·字数(·模块)；codeset → 更新

→ 两类卡同结构、`min-h` + `mt-auto` 保证等高，无空洞。VISIBLE 标签 5→3。

## 布局（Articles 页）

- 顶部吸顶条瘦身：仅 TabsList + 新建（搜索/筛选/排序/视图移入主区）。
- TabsContent 改 `lg:grid-cols-[210px_1fr]`：
  - `<aside>` facet 边栏（sticky）：来源（内置/codeset，仅有 codeset 时显示）+ 标签（多选、计数、色点、管理入口）。复用新增 FacetGroup/FacetItem/FilterChip。
  - 主区：工具条（搜索 + 排序 DropdownMenu + grid/list + 窄屏筛选按钮）+ 已选 chip 行（来源 + 标签，可移除 + 清除全部）+ feed 网格/列表。
- 窄屏：facet 收进「筛选」折叠面板（`hidden lg:block` + `lg:hidden` 面板）。

## 排序

新增 `sort: 'updated'|'created'|'name_asc'|'words'`，feed 在置顶优先后按 sort 维度排。

## 保留功能（不丢）

DocCard 置顶角标 / ⋮ 菜单（打开/发布/置顶/归档/删除）/ hover markdown 预览 / 标签点击 / Paradigm 绑定（compact）；codeset 打开/promote。Tags 管理 Dialog 经 facet「管理」入口保留。

## 兼容/回滚

纯前端；不动数据/接口/Templates 页。`git revert` 可回滚。

## 验证

tsc + next build；frontend-verify：卡片等高（量 article 高度方差）、facet 来源/标签过滤 + chip、排序、grid/list、窄屏折叠、DocCard 功能、console error=0。
