# 方案设计

## 候选方案

### 方案 A：把 UA `LearnPanel.tsx` 直接搬进来

优点：外观和结构最接近。

缺点：UA 依赖 `graph.tour`、Zustand store、`selectNode` 和 Markdown tour 数据；本项目当前数据模型不同，直接搬会变成大量适配胶水。

### 方案 B：保留本地数据模型，按 UA 结构重建 LearnPanel

优点：

- 符合当前 Cards model 和导航体系。
- 能复用现有 `onReveal`、locale、CSS module 和 tour highlight。
- 可分层测试 tour step 派生逻辑。

缺点：不是源码级逐行同构，但行为和 UI 结构更贴近 UA。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `cardsTour.ts`：
   - 从 `CardsGraphModel` 和 locale 构建 `CardsTourStep[]`。
   - 每步包含 `order`、`title`、`description`、`languageLesson`、`nodeIds`、`references` 和统计。
   - 引用组件优先包含当前 layer 和该 layer 下连接/规模靠前的 packages。
2. `useCardsTour` 增加 `nextTourStep` / `previousTourStep`：
   - `goTourStep(index)` 仍支持任意索引跳转。
   - `nextTourStep()` 在最后一步结束 tour，不再循环。
   - `previousTourStep()` 在第一步保持第一步。
3. `CardsLearnPanel`：
   - 未开始：显示标题、步数、guided walkthrough、开始按钮和步骤列表。
   - 进行中：显示 tour header、进度条、正文、lesson、引用组件 pills、dots、Prev / Next / Finish。
   - 引用组件点击 `onReveal(nodeId)`。
4. `CardsSidebar` 传入 `onReveal`。
5. 补 locale 字段和 CSS。
6. 增加单测覆盖 tour step 派生、最后一步 Finish、引用组件点击。

## 兼容性

- 现有学习模式入口不变。
- 现有 tour highlight 不变，仍以 layer node 为主。
- 现有 ProjectOverviewPanel 的 start/step 行为不变。
- 不修改后端和 GeoJSON contract。

## 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx src/__tests__/codesets/ua-cards-tour-highlight.test.tsx`
- `npx tsc --noEmit`
- `npm run build`
- 部署 3000。
- 真实浏览器进入 Cards 学习模式，启动 tour，确认 active step、dots、引用组件和 Finish 可用且 console error 为 0。
