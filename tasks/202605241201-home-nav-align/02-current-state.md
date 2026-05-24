# 现状分析

## 文档信息

- Task ID: 202605241201-home-nav-align
- 日期: 2026-05-24

## 当前功能实现位置

- 主页：`web/app/src/app/page.tsx`
- 功能页布局：`web/app/src/app/(dashboard)/layout.tsx`
- 功能页顶部栏：`web/app/src/components/layout/top-navbar.tsx`
- 沉浸式布局封装：`web/app/src/components/layout/immersive-mode.tsx`
- 国际化文案：`web/app/src/lib/i18n.tsx`

## 关键代码路径

- 主页 `HomePage` 自己声明 `<header>`，包含 logo、`AdvisorIcon`、4 个纯文本导航入口、`LanguageToggle` 和登录/打开工作区按钮。
- 功能页通过 `(dashboard)/layout.tsx` 包裹 `ImmersiveLayout`，再由 `ImmersiveLayout` 渲染 `TopNavbar`。
- `TopNavbar` 内部维护完整导航项：代码、文章、图表、SKILL集、Tack、任务中心、工作台，并包含图标、激活态、语言切换、用户下拉菜单和移动端菜单。

## 数据流与调用链

- 主页加载时调用 `checkAuth()` 获取登录状态，并根据 `isAuthenticated` 决定主按钮跳转。
- 功能页布局也调用 `checkAuth()`，未登录时跳转 `/login`。
- `TopNavbar` 通过 `usePathname()` 判断激活菜单，通过 `useAuthStore()` 获取用户信息和退出登录动作。

## 已知问题

- 主页导航与功能页导航是两套实现，菜单项数量、图标、间距、激活态和右侧用户入口都不一致。
- 主页导航只显示 4 个入口，缺少“文章”“SKILL集”“任务中心”等功能页入口。
- 用户截图中圈出的顶部功能区需要整体向右移动，目前功能页导航由 `lg:ml-8` 控制左侧偏移。

## 相关模块、接口、配置、表结构

- 相关模块：Next.js App Router 前端页面与共享布局组件。
- 接口：无新增或变更。
- 配置：无新增或变更。
- 表结构：无变更。

## 可能受影响的上下游

- 上游：认证状态 store、国际化上下文、路由 pathname。
- 下游：主页首屏导航、所有 dashboard 功能页顶部导航、桌面宽度下的导航布局。
- 移动端导航仍由 `TopNavbar` 维护，主页复用后移动端也会继承统一菜单。
