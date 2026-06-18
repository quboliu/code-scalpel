# 现状分析

## UA 原生实现

参考文件：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileLayout.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileBottomNav.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileDrawer.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/hooks/useIsMobile.ts`

UA 做法：

- `useIsMobile(768)` 判断小屏。
- 小屏时直接返回 `MobileLayout`，不使用桌面 shell。
- 顶部栏包含菜单、项目名、搜索开关。
- 中间区域有 graph / info / files 三个 absolute pane。
- 非当前 pane 使用 `invisible pointer-events-none`，不使用 `display:none`，确保图组件保持尺寸和状态。
- 底部 `MobileBottomNav` 提供三 Tab。
- Drawer 承载 persona、view、diff、filter、legend、工具和 theme 等控制入口。
- 选中节点后自动切到 `info`。

## 本地 Cards 现状

参考文件：

- `CardsDashboardShell.tsx`
- `CardsGraphView.tsx`
- `CardsSidebar.tsx`
- `cards.module.css`

当前实现：

- 桌面 Shell 固定为 header + search + warning + main(canvas + sidebar)。
- `@media (max-width: 980px)` 只把 `.main` 改成纵向排列，`.sidebar` 变为底部区域。
- `CardsSidebar` 内部有 info / files / trail 三个 tab，但不可由外部控制。
- 没有移动端顶部栏、底部导航或抽屉。

主要问题：

- 小屏上画布和信息区域互相挤压，视觉不像 UA。
- 文件面板只能通过右侧栏内部 tab 进入，不符合移动端底部主导航。
- 画布/侧栏的切换不是 pane 模式，用户在手机上缺乏明确的导航结构。
