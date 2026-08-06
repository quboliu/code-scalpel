# 现状分析

## 文档信息

- Task ID: 202605212222-menu-label-rename
- 日期: 2026-05-21

## 当前实现位置

- 首页顶部导航位于 `web/app/src/app/page.tsx`，文案来自 `home.nav.*` i18n key。
- 工作台顶部导航位于 `web/app/src/components/layout/top-navbar.tsx`，文案来自 `layout.*` i18n key。
- 文案集中定义在 `web/app/src/lib/i18n.tsx`，同时维护英文与中文两套文案。
- `Documents` 与 `Diagram Sets` 在部分功能页一级标题中存在硬编码，需要同步处理以避免视觉不一致。

## 关键代码路径

- 首页导航: `page.tsx` -> `useI18n()` -> `home.nav.codesets`、`home.nav.diagramSets`、`home.nav.agent`
- 工作台导航: `TopNavbar` -> `useI18n()` -> `layout.codesets`、`layout.docCollections`、`layout.graphTemplates`、`layout.agentWorkbench`
- 首页入口卡片: `page.tsx` -> `home.module.*.title`
- 功能页标题:
  - `doc-collections/page.tsx`
  - `doc-collections/[documentId]/page.tsx`
  - `diagram-sets/page.tsx`

## 已知问题

- 顶级菜单旧名称偏长，和用户要求的新命名不一致。
- 如果只改顶部导航，首页入口卡片和功能页标题仍会显示旧名称，用户从首页进入具体页面时会看到新旧名称混用。

## 影响上下游

- 本次只影响前端展示文案。
- 不影响后端 API、数据库、路由、权限、上传、图谱分析、绘图渲染等业务链路。
