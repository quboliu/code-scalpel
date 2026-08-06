# 需求分析

## 背景

Cards 视图持续对标 Understand Anything。当前移动端已经有顶部栏、底部 Graph / Info / Files tab、抽屉和保持 React Flow 挂载的基础架构。但移动端抽屉内容目前直接复用桌面 `CardsHeader`，再通过 CSS 隐藏部分区域。这种方式不符合 UA 原生 `MobileDrawer` 的分区控制面板结构，也会让移动端控件顺序和语义混乱。

## 目标

- 将 Cards 移动端 drawer 改成 UA 式分区控制面板。
- 不再把桌面 Header 整体塞入 mobile drawer。
- 分区展示角色、视图、差异、节点类型、工具和主题等移动端常用控制。
- 保留现有移动端 Graph / Info / Files tab 和搜索展开逻辑。
- 保持现有功能事实源，不新增第二套状态。

## 非目标

- 不重做移动端画布缩放。
- 不引入 UA 的 Zustand store。
- 不改变桌面 Header。
- 不新增后端接口。

## 用户故事

- 作为移动端用户，我打开菜单时希望看到清晰分区的控制面板，而不是桌面工具栏折叠后的混杂按钮。
- 作为调试用户，我希望移动端仍可访问差异、筛选、导出、路径、语言、主题和帮助入口。
- 作为后续开发者，我希望移动端 drawer 有独立组件，后续补 UA 功能时不继续堆 CSS 覆盖桌面 Header。

## 输入输出

- 输入：移动端菜单按钮、drawer 内各控制项点击。
- 输出：对应 persona、domain mode、diff、filter、export、path、locale、theme、help 等状态变化。

## 影响范围

- Cards 移动端 drawer 内容编排。
- CardsGraphView 移动端 props 组装。
- Cards 样式。
- 单元测试和真实移动 viewport 冒烟验证。

## 约束

- 使用现有 Cards 状态和组件。
- 同步中英文默认文案。
- 移动端 drawer 打开时继续锁定 body scroll，Esc 可关闭。
- React Flow 主画布 pane 保持挂载。

## 风险

- Drawer 内复用菜单型组件时，弹层 z-index 可能互相影响。
- 移动端按钮过多，若没有分组会继续显得拥挤。
- 替换 `headerNode` 复用后，可能遗漏某个移动端入口。

## 验收

- 移动端打开菜单后，drawer 内出现分区标题。
- Drawer 内可切换 Overview / Learn / Deep Dive。
- Drawer 内可切换结构 / 领域视图。
- Drawer 内可打开差异来源、筛选、导出、路径、语言、主题、帮助入口。
- 桌面 Header 不受影响。
- 单元测试、类型检查、lint、构建通过。
- 3000 部署后移动 viewport 真实页面验证 console error 为 0。
