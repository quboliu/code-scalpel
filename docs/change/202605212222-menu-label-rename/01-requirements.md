# 需求分析

## 文档信息

- Task ID: 202605212222-menu-label-rename
- 日期: 2026-05-21
- 任务级别: A 级
- 任务类型: UI 菜单与入口标题文案调整

## 需求背景

用户要求调整 UI 顶级菜单名称：`Codesets` 改为 `Code`，`Diagram Sets` 改为 `Diagrams`，`Documents` 改为 `Articles`，`Agent Workbench` 改为 `Agents`。

## 目标

- 更新 dashboard 顶栏菜单显示名。
- 更新首页顶栏对应菜单显示名。
- 同步首页入口卡片与相关功能页一级标题，避免菜单名称和入口标题混用旧词。
- 中文模式同步收敛语义，避免中英文切换后仍显示旧概念。
- 不改变路由、权限、页面组件或数据结构。

## 非目标

- 不重命名 URL 路径。
- 不批量重命名路由、接口、变量名、数据模型里的 `codeset`、`diagram set`、`document` 等领域对象名。
- 不改后端接口、数据库或配置。

## 影响范围

- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/doc-collections/page.tsx`
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- `web/app/src/app/(dashboard)/diagram-sets/page.tsx`
- `docs/change/202605212222-menu-label-rename/*`

## 验收标准

- 英文顶栏显示 `Code / Articles / Diagrams / Agents`。
- 首页英文顶栏显示 `Code / Diagrams / Agents`。
- 中文模式下对应菜单显示为更短的新名称。
- `npm run build` 通过。
