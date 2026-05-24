# 需求分析

## 需求背景

用户反馈主页 `/` 与代码集页 `/codesets` 顶部的 Code Scalpel 标识和 logo 位置不统一；同时主页缺少 `/codesets` 已有的 AI 助手图标与入口，导致从主页进入工作区前后导航体验不一致。

## 目标与非目标

- 目标：让 `/codesets` 的 Code Scalpel 与 logo 起始位置和主页保持一致。
- 目标：在主页顶部加入 AI 助手图标与入口，入口行为与 dashboard 页面一致。
- 非目标：不重构整体首页视觉、不调整业务路由、不改变 AI 助手对话逻辑。

## 输入输出

- 输入：现有主页 header、dashboard TopNavbar、AdvisorIcon 与 AdvisorWidget 实现。
- 输出：统一后的顶部品牌区位置，以及主页可见可点击的 AI 助手入口。

## 影响范围

- 前端主页：`web/app/src/app/page.tsx`
- Dashboard 顶部导航：`web/app/src/components/layout/top-navbar.tsx`
- AI 助手状态：复用现有 `AdvisorIcon` 与 `AdvisorWidget`。

## 约束条件

- 必须先完成分析与设计文档后再修改代码。
- 不引入新图标库，复用现有 `lucide-react` 与现有组件。
- 不扩大到无关页面重构。

## 风险点

- 调整 dashboard 顶栏布局可能影响导航项在不同宽度下的排列。
- 主页直接挂载 AI 助手入口时，需要同时挂载浮窗组件，否则图标点击后没有可见入口。

## 验收标准

- `/` 顶部显示 AI 助手图标，点击后能打开 AI 助手浮窗或入口。
- `/codesets` 顶部 Code Scalpel 与 logo 的水平起始位置与主页一致。
- 构建检查通过。
- 如能启动页面，应使用浏览器验证两个页面的顶部布局。
