# 需求分析

## 背景

Cards 视图继续对标 Understand Anything（UA）原生功能。对照 UA `ProjectOverview`、store 和 `GraphView` 后发现，本地项目概览内容已基本覆盖，但 Learn/Tour 行为仍偏弱：当前 tour 主要通过选中 layer 表达进度，没有独立的 tour highlight、等待定位提示和高亮节点 fit 语义。

## 目标

- 补齐 UA tour 的核心体验：当前 tour step 对应节点应独立高亮。
- 启动或切换 tour step 后，画布应自动定位到高亮节点。
- 定位期间展示 UA 风格的 “Locating tour highlight” 提示。
- 保持现有 Learn panel、快捷键、历史导航和选中逻辑可用。

## 非目标

- 不改变 Cards tour 的 step 来源，本切片仍以 layer 作为项目导览步骤。
- 不引入 UA Zustand store。
- 不重写 ProjectOverviewPanel。
- 不改变后端数据结构。

## 用户故事

- 作为代码阅读者，我点击开始导览后，希望画布明确告诉我当前正在看哪个节点，而不是只在侧栏有进度。
- 作为代码阅读者，我按下一步/上一步时，希望画布自动移动到当前 tour 节点。
- 作为代码阅读者，我希望定位需要等待时有明确提示。

## 输入输出

- 输入：CardsGraphModel、当前 tourActive / tourIndex、React Flow 节点状态。
- 输出：当前 tour step 的 highlighted node id、节点高亮样式、自动 fit 行为和定位提示。

## 影响范围

- `useCardsTour.ts`
- `CardsGraphView.tsx`
- `CardsGraphCanvas.tsx`
- `CardsNodes.tsx`
- `cardsModel.ts`
- `cards.module.css`
- Cards tour 相关测试

## 风险

- tour fit、selected fit、slice autofit 可能互相抢 viewport，需要避免 tour active 时 selected fit 覆盖 tour fit。
- 高亮状态如果与 path highlight 复用不当，会混淆“路径查找”和“导览”。
- React Flow 节点还没测量时立即 fit 可能失败，需要轮询节点可用性并提供 fallback。

## 验收

- `useCardsTour` 能返回当前 step 的 highlighted node ids。
- tour active 时当前 layer 节点有独立高亮样式。
- tour active 切换 step 后自动 fit 到 highlighted node。
- 定位期间出现 `Locating tour highlight` 提示，完成后消失。
- 测试、类型检查、构建通过，3000 部署并真实页面可访问。
