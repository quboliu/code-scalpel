# 现状分析

## 文档信息

- Task ID: 202605212201-home-dashboard-visual-unification
- 日期: 2026-05-21

## 当前首页实现

文件: `web/app/src/app/page.tsx`

首页视觉基准:

- 页面底色: `bg-[#fbfbf8]`
- 文字主色: `text-[#151714]`
- 顶栏背景: `bg-[#fbfbf8]/90 backdrop-blur-md`
- 顶栏边框: `border-black/[0.06]`
- 品牌文字: `text-lg font-bold leading-7`
- 菜单文字: `text-base font-semibold leading-6`

## 当前 dashboard 实现

文件:

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/components/layout/immersive-mode.tsx`

Dashboard 当前状态:

- 外层布局底色: `bg-gray-50/50`
- 顶栏背景: `bg-white`
- 顶栏边框: `border-border/50`
- 顶栏额外阴影: `shadow-[0_1px_0_rgba(0,0,0,0.04)]`
- 品牌文字: 已是 `text-lg font-bold leading-7`
- 菜单文字: 已是 `text-base font-semibold leading-6`

## 已知差异

- 页面背景不一致: 首页是暖白 `#fbfbf8`，dashboard 是灰白 `bg-gray-50/50`。
- 顶栏背景不一致: 首页是暖白半透明，dashboard 是纯白。
- 顶栏边框体系不一致: 首页使用黑色低透明度，dashboard 使用设计 token `border-border/50`。
- 字体大小和粗细目前已经接近首页，但需要用浏览器再次验证英文和中文模式。

## 调用链

- `(dashboard)/layout.tsx` 渲染 `ImmersiveLayout`。
- `ImmersiveLayout` 在非沉浸模式下统一渲染 `TopNavbar`。
- 所有 dashboard 功能页顶栏统一受 `TopNavbar` 影响。

## 受影响上下游

- 受影响: 所有 dashboard 功能页，包括 `/codesets`、`/doc-collections`、`/diagram-sets`、`/skills`、`/agent-workbench`、`/tasks`、`/draw`。
- 不受影响: 首页、登录页、注册页、API、认证、数据库和 Worker。

