# 03 方案设计

## 借鉴对标

- GitHub Trending：行式列表（图标 + 名称链接 + 描述 + 语言色点/元信息一行）、语言下拉、日期范围分段。
- HuggingFace Models：左侧 facet 边栏（多选 + 计数）、排序下拉、grid/list、已选 filter pill。

## 布局

```
Header（标题 + 结果计数 + New Codeset）
└ lg:grid-cols-[210px_1fr]
   ├ aside facet 边栏（lg 固定；窄屏收进「筛选」可展开面板）
   │   语言 / 可见性 / 来源 三组：标题 + 勾选项（手写 checkbox + 语言色点 + 计数）
   └ 主区
       工具条：搜索框 + 排序▾ + grid/list 切换（+ 窄屏「筛选」按钮）
       已选 facet chip 行（可逐个移除 + 清除全部）
       grid（GitHub repo 卡）/ list（GitHub Trending 行）
```

## 卡片（grid，GitHub repo 风）

repo 图标（Lucide `FolderGit2`，中性）+ 名称（`font-semibold`，hover→primary）+ 可见性图标；描述 2 行；元信息排：语言色点+名 · 来源（git/upload 图标+文案）· 更新时间（`History` 图标）。去渐变条/emoji。`hover:-translate-y-0.5 + shadow`。

## 列表行（list，GitHub Trending 风）

`divide-y rounded-xl border bg-card`；每行：repo 图标 + 名称(+可见性 Badge) + 描述截断 + 右侧元信息（语言色点 · 来源 · 更新）。md 以下隐藏右侧元信息。

## 状态

`query / selectedLangs:Set / selectedVis:Set / selectedSource:Set / sort('updated'|'created'|'name_asc'|'name_desc') / viewMode('grid'|'list', localStorage 'codesets.view') / filtersOpen(窄屏)`。

## 过滤 + 排序

facet 计数从全量 projects 统计（静态）。过滤：query 文本 + 语言∈selectedLangs（空=不限）+ 可见性 + 来源；排序按 sort。语言列表 = 出现过的语言按计数降序（无语言归「未知」桶）。

## langColor（GitHub linguist 摘选）

TypeScript #3178c6 / JavaScript #f1e05a / Go #00ADD8 / Python #3572A5 / Rust #dea584 / Java #b07219 / C #555555 / C++(cpp) #f34b7d / C# #178600 / Ruby #701516 / PHP #4F5D95 / Swift #F05138 / Kotlin #A97BFF / Shell #89e051 / HTML #e34c26 / CSS #563d7c / Vue #41b883；fallback #94a3b8。lowercase 归一。

## 兼容 / 回滚

纯前端；保留失败/空/加载态、New Codeset 入口、`/codesets/{id}` 路由。`git revert` 可回滚。

## 验证

tsc + next build；frontend-verify：默认 grid 卡 GitHub 风无彩虹；切 list 行式且持久；facet 三组多选过滤 + 计数 + chip 清除；排序；窄屏 facet 折叠可用；console error=0。
