# 交付总结与闭环

## 文档信息

- Task ID: 202605212222-menu-label-rename
- 日期: 2026-05-21
- 闭环状态: 已闭环

## 任务目标

按用户要求重命名 UI 顶级菜单，并同步首页入口卡片与相关功能页一级标题，不改变路由和功能。

## 变更说明

- 英文菜单:
  - `Codesets` -> `Code`
  - `Documents` -> `Articles`
  - `Diagram Sets` -> `Diagrams`
  - `Agent Workbench` -> `Agents`
- 中文菜单同步简化:
  - `代码集` -> `代码`
  - `文档集` -> `文章`
  - `图表集` -> `图表`
  - `Agent 工作台` -> `Agents`
- 首页入口卡片标题同步为新名称。
- `Documents` 与 `Diagram Sets` 相关功能页一级标题同步为 `Articles` 与 `Diagrams`。

## 改动文件

- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/doc-collections/page.tsx`
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- `web/app/src/app/(dashboard)/diagram-sets/page.tsx`
- `docs/change/202605212222-menu-label-rename/*`

## 验证结果

- ✅ `npm run build` 通过。
- ✅ 3002 已重新启动，监听 `0.0.0.0:3002`。
- ✅ 首页与 `/codesets` 返回 HTTP 200。
- ✅ Chromium 渲染首页确认顶部导航显示 `Code / Diagrams / Agents / Draw`。
- ✅ Chromium 渲染首页确认入口卡片显示 `Code / Diagrams / Agents / Draw`。

## 是否达标

已达标。3002 可用于验收：`http://192.168.67.3:3002/`。

## 已知限制

- 路由和内部领域对象名仍保留 `codesets`、`doc-collections`、`diagram-sets`、`agent-workbench`，这是本次方案的刻意边界。
- `View all codesets`、返回代码集等非菜单流程文案未在本次任务中批量改名，避免影响领域语义。
