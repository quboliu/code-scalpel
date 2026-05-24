# 现状分析

## 文档信息

- Task ID: 202605241217-nav-right-shift-followup
- 日期: 2026-05-24

## 当前功能实现位置

- 共享顶部导航：`web/app/src/components/layout/top-navbar.tsx`
- 主页：`web/app/src/app/page.tsx`
- 上一轮任务：`tasks/202605241201-home-nav-align/`

## 当前实现

上一轮已让主页复用 `TopNavbar`，当前桌面导航 class 为：

```tsx
<nav className="hidden items-center gap-0.5 lg:ml-12 lg:flex xl:ml-14">
```

该实现让主页和功能页一致，但右移幅度不足。

## 用户症状与证据

用户明确反馈“往右移这个事儿”没有做好。重新量测用户截图红框：

- `PixPin_2026-05-24_23-58-38.png`（主页截图，宽 3024）红框左边界约 `x=1186`。
- 上一轮浏览器验证宽度为 2048，导航左边界为 `x=672`，折算到 3024 宽约为 `x=992`。

因此上一轮虽然统一了导航组件，但菜单功能区在用户主页参考尺度下仍比红框位置偏左约 194px，确实没有满足“往右移”的视觉要求。

## 关键调用链

- `HomePage` 渲染 `TopNavbar`。
- dashboard 页通过 `ImmersiveLayout` 渲染 `TopNavbar`。
- `TopNavbar` 内部的 `<nav>` margin 控制菜单功能区相对 logo、Advisor 图标和右侧控制区的位置。

## 假设列表

1. 如果根因是 `lg:ml-12 xl:ml-14` 幅度太小，那么把桌面导航改为固定更大的左 margin 会让红框区域明显右移。
2. 如果根因是导航容器仍在 `max-w-7xl` 内被左侧 logo 约束，那么只改 `<nav>` margin 可以移动菜单，但不能移动右侧语言/用户区。
3. 如果用户希望红框包含“菜单 + 右侧语言/用户区”整体右移，那么需要改整个 header 内部布局，而不是只改 `<nav>`。

第二次调整后用户仍反馈不够右、不协调，并给出 HuggingFace 参考图。新证据支持假设 2 和 3：HuggingFace 是全宽 header，右侧功能区靠近页面右边；当前 `max-w-7xl mx-auto` 会让右侧控制区停在页面中部。

## 可能受影响上下游

- 主页首屏导航。
- `/codesets` 等功能页顶部导航。
- 1280px 至 1536px 之间的桌面宽度可能更容易拥挤，需要使用响应式 margin 控制。
