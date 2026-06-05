# 02 现状分析

## 文件

`web/app/src/app/(dashboard)/codesets/page.tsx`（单文件，236 行，卡片内联）。

## 现状要点

- L18-29 `CARD_GRADIENTS`：10 套渐变，按 index 循环做卡片顶部色条（彩虹来源）。
- L34-48 `langEmoji`：语言→emoji（违背"SVG 不用 emoji"规范）。
- L54-57 query：`api.projects.list()` 取全部，前端处理。
- L61-70 `filteredProjects`：仅按 query 文本过滤 name/desc/language。
- L72-83 stats：total/public/private/languages 计数。
- L130-157 工具条：stats 行 + 搜索框（无筛选/排序/视图切换）。
- L181-232 grid：`sm:grid-cols-2 lg:grid-cols-3`，卡片 = 渐变条 + emoji + 名称 + 描述 + 语言/可见性 Badge + Heart+更新时间（Heart 图标语义错误，应为时钟）。

## 数据（lib/api.ts:54）

`Project { id, owner_id, name, description, visibility:'public'|'private', source_type:'git_url'|'zip_upload', source_url?, language?, created_at, updated_at }`。无评分/下载/标签。

## 可复用件

- `@/components/ui/{button,badge,dropdown-menu}` 存在；**无 checkbox**（手写）。
- `formatDate`、`useI18n`（`t` + `locale`）。新增文案用 `locale ? zh : en` 内联（避免改 i18n 字典）。
- 现有 `langEmoji` 弃用；新增 `langColor`（GitHub linguist 色）。

## 风险

- 单文件较大重写，注意保留：失败态、空态、加载骨架、New Codeset 入口、卡片可点进详情路由 `/codesets/{id}`。
- 响应式：facet 侧栏在窄屏的退化（折叠面板）。
