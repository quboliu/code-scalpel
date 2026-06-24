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

当前更明确的根因判断如下：

1. `AnalysisView` 采用垂直 `flex`，同时混用了百分比高度、`flex-1`、固定 `32px` 高度和条件显示的分隔条高度，首次折叠时浏览器对剩余空间的分配并不稳定。
2. 图谱区即便声明了 `calc(100% - 32px)`，在该 flex 上下文里也不一定能立即得到最终可用高度，因此视觉上会保留原始 55% 高度附近的占位。
3. `FileGraphView` 本身只依赖外部触发的 resize，同步问题会放大上述布局分配异常，但布局层面的高度计算不确定性仍是首因。
4. 现有“状态变化后立即派发 `window.resize`”的补偿方案会在布局过渡期间触发 `graph.setSize()`，与 G6 的滚轮缩放动画并发时可触发 `Cannot read properties of null (reading '0')`。
