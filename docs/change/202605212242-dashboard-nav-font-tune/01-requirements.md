# 需求分析

## 文档信息

- Task ID: 202605212242-dashboard-nav-font-tune
- 日期: 2026-05-21
- 任务级别: S 级
- 任务类型: UI 字体微调

## 需求背景

用户反馈 `/codesets` 等工作台页面顶部菜单 `Code / Articles / Diagrams / Skills / Agents / Tasks / Draw` 的字体仍略大、略粗，希望再小一点、细一点，并明确要求主页不要动。

## 目标

- 仅调整工作台顶部菜单字体大小与字重。
- 保持主页导航字体不变。
- 保持菜单位置、路由、文案、图标和交互不变。

## 非目标

- 不调整首页导航。
- 不调整品牌名 `Code Scalpel` 字体。
- 不调整路由、权限、接口或数据结构。

## 影响范围

- `web/app/src/components/layout/top-navbar.tsx`
- `docs/change/202605212242-dashboard-nav-font-tune/*`

## 验收标准

- `/codesets` 等工作台页面顶部菜单比当前更小、更细。
- 首页 `/` 顶部菜单样式保持不变。
- `npm run build` 通过。
- 3002 重启后可访问。
