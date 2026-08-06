# 需求分析

## 背景

Cards 视图正在持续对齐 Understand Anything dashboard。当前本地 LearnPanel 只有 layer 列表、简单进度和前后按钮；UA 原生 LearnPanel 有更完整的三态交互、活跃步骤正文、语言/概念讲解、引用组件 pills、步骤 dots 与最后一步 Finish 行为。

## 目标

- 将 Cards LearnPanel 升级为更接近 UA 原生 LearnPanel 的结构和交互。
- 从现有 layer/package 统计派生可读的 tour step，不要求新增后端 tour 数据。
- 支持未开始、进行中、无 tour 三态。
- 进行中状态展示步骤标题、说明、概念讲解、引用组件、进度条、步骤 dots、Prev / Next / Finish。
- 引用组件 pill 可复用现有 `onReveal` 定位到图上的 layer/package。

## 非目标

- 不接入 LLM 生成 tour。
- 不新增数据库字段或 API。
- 不重写整体 Cards 状态机。
- 不引入 DomainGraphView / KnowledgeGraphView。

## 用户故事

- 作为首次阅读代码库的用户，我可以在学习模式里看到每一步为什么重要，而不只是看到 layer 名字。
- 作为导览用户，我可以点击步骤 dots 跳转，也可以点击引用组件定位到对应节点。
- 作为导览用户，到最后一步时按钮语义应该是完成导览，而不是永远循环下一步。

## 输入输出

- 输入：`CardsGraphModel.layers`、每个 layer 下的 packages、当前 tour 状态、locale。
- 输出：结构化 tour step 列表和更完整的 LearnPanel UI。

## 影响范围

- `CardsLearnPanel.tsx`
- `CardsSidebar.tsx`
- `useCardsTour.ts`
- `cards.module.css`
- `locales.ts`
- 新增 tour step 派生工具和测试。

## 风险

- 如果 tour step 仍按 modulo 循环，最后一步 Finish 语义会失真。
- 如果引用组件点击不复用 `onReveal`，会造成另一套导航逻辑。
- 如果文案过长，侧边栏会溢出或遮挡移动端内容。

## 验收

- LearnPanel 未开始状态有 UA 风格步骤列表和开始按钮。
- Tour active 状态有进度条、步骤正文、概念讲解、引用组件、dots 和 Prev / Next / Finish。
- 最后一步点击 Finish 结束 tour。
- 引用组件 pill 能触发 `onReveal`。
- 单测、类型检查、构建通过。
- 3000 部署，真实页面可打开学习模式并无 console error。
