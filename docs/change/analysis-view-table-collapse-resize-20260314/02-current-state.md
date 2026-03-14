# 现状分析

## 当前功能实现位置

- 主页面文件：`web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `AnalysisView` 负责图谱区、分隔条、表格区的垂直布局和折叠状态管理。
- `FileGraphView` 负责 G6 图谱实例创建、数据渲染和尺寸同步。

## 关键代码路径

1. `AnalysisView` 中使用 `splitPercent` 控制双区展开时的高度比例。
2. 图谱区高度样式为：
   - 图谱折叠：`32px`
   - 表格折叠：`calc(100% - 32px)`
   - 默认展开：`${splitPercent}%`
3. 表格区在折叠时设置 `height: 32px`，未折叠时使用 `min-h-0 flex-1`。
4. `FileGraphView` 初始化 G6 图实例后，仅在 `window.resize` 时调用 `graphRef.current.setSize(...)`。

## 数据流 / 调用链

1. 用户点击表格折叠按钮。
2. `toggleTableCollapsed` 更新 `tableCollapsed` 状态。
3. `AnalysisView` 重新渲染，尝试通过外层容器 `style.height` 调整图谱区高度。
4. 图谱内部 `FileGraphView` 未监听容器自身尺寸变化，因此画布尺寸是否更新取决于浏览器窗口是否发生 resize。

## 已知问题

- 首次直接折叠表格时，图谱视觉区域未填满剩余空间，底部出现空白。
- 当前仅监听 `window.resize`，无法覆盖折叠面板、拖拽分栏、父容器布局切换等非窗口级尺寸变化。
- 现有 `setSize` 调用缺少足够的防御式检查，已知存在 G6 内部 canvas 为空时的崩溃风险。

## 相关模块、接口、配置

- 前端依赖：`@antv/g6@^5.0.25`
- 相关 React 状态：
  - `splitPercent`
  - `graphCollapsed`
  - `tableCollapsed`
- 相关 DOM 引用：
  - `splitContainerRef`
  - `containerRef`
  - `graphRef`

## 可能受影响的上下游

- 上游：文件分析数据 `data.nodes`、`data.edges` 不受本次变更影响。
- 下游：
  - 图谱节点/边选中交互
  - 图谱与表格折叠/展开切换
  - 分隔条拖拽调整布局

## 根因判断

综合代码与现象，问题更可能由两个因素叠加导致：

1. 分栏布局在折叠态与比例态之间切换时，图谱区缺少明确的 flex 约束，导致外层高度分配不稳定。
2. 即便外层容器实际高度已扩大，`FileGraphView` 也不会因容器尺寸变化自动触发 `setSize`，从而造成画布仍停留在旧高度，表现为空白。
