# 现状分析

## 当前功能实现位置

- 主页 `/`：`web/app/src/app/page.tsx` 内部直接实现 `<header>`。
- Dashboard 页面 `/codesets`：`web/app/src/app/(dashboard)/layout.tsx` 渲染 `ImmersiveLayout`，再由 `TopNavbar` 提供顶部导航。
- AI 助手入口：`web/app/src/components/advisor/advisor-icon.tsx`。
- AI 助手浮窗：`web/app/src/components/advisor/advisor-widget.tsx`。

## 关键代码路径

- `/` → `HomePage` → 自定义 header → 只有语言切换与登录/工作区按钮，没有 `AdvisorIcon` 与 `AdvisorWidget`。
- `/codesets` → dashboard layout → `TopNavbar` → logo 区 + `AdvisorIcon` + 导航项。

## 数据流与调用链

- `AdvisorIcon` 读取 `useAdvisorStore` 的 stream、messages、mode、widgetOpen，并调用 `toggleWidget` 切换浮窗。
- `AdvisorWidget` 读取同一 store，负责渲染浮窗内容。
- Dashboard layout 会在非 `/assistant` 页面设置 `advisor` 为 widget 模式。

## 已知问题

- 主页 header 使用 `mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`，品牌区在居中容器内。
- `TopNavbar` 当前是全宽 flex，logo 区使用 `pl-4 lg:pl-6`，没有和主页一样的居中 max-width 容器。
- 主页缺少 AI 助手图标，也没有挂载 `AdvisorWidget`。

## 相关模块、接口、配置、表结构

- 相关模块：主页、dashboard 顶栏、AI 助手浮窗。
- 接口：无新增或变更。
- 配置：无新增或变更。
- 表结构：无变更。

## 可能受影响的上下游

- 受影响：所有 dashboard 页面的顶部导航水平布局。
- 不受影响：后端 API、鉴权逻辑、数据库、图谱分析流程。
