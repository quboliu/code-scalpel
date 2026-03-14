# 方案设计

## 候选方案对比

## 方案一：仅调整 `AnalysisView` 外层 CSS 高度逻辑

- 做法：为图谱区和表格区补齐 `min-h-0`、`shrink-0`、`flex-1` 等约束，确保折叠后外层 DOM 高度正确分配。
- 优点：改动小，风险低。
- 缺点：无法解决 G6 画布不响应容器尺寸变化的问题，视觉空白仍可能存在。

## 方案二：仅在状态切换时手动触发 G6 `setSize`

- 做法：在 `AnalysisView` 或 `FileGraphView` 中监听 `tableCollapsed`、`graphCollapsed`、`splitPercent`，在状态变化后直接调用 `setSize`。
- 优点：可覆盖折叠状态变化。
- 缺点：耦合布局状态与图谱实现，且无法覆盖其他容器尺寸变化场景；动画过程中的多次尺寸变化处理不充分。

## 方案三：补强布局约束，并在 `FileGraphView` 使用安全的 `ResizeObserver`

- 做法：
  - 调整 `AnalysisView` 的 graph/table 区域 flex 约束，明确折叠态和展开态的高度分配。
  - 在 `FileGraphView` 中监听图谱容器自身尺寸变化，统一处理折叠、拖拽、父容器重排等场景。
  - 为 `setSize` 增加尺寸有效性和异常保护，避免 G6 因内部 canvas 状态异常崩溃。
- 优点：覆盖面完整，职责清晰，能同时解决布局和画布自适应问题。
- 缺点：实现略复杂，但仍限定在单文件内。

## 最终方案与选择理由

初版实现曾按方案三引入 `ResizeObserver`，但实际部署后出现图谱初始化回归。进一步分析后，最终调整为“把 `AnalysisView` 的纵向布局从混合 flex 高度切换为显式 grid 行高控制，并仅在布局稳定后触发安全 resize”的方案。

原因：

- 问题不仅是画布 resize，同样是布局行高分配不确定。
- `ResizeObserver` 理论上覆盖更完整，但在当前 G6 初始化时序下存在回归风险。
- 用 `gridTemplateRows` 显式描述三段高度，可以避免 flex 场景下 `% + flex-1 + 固定高度` 的混合计算问题。
- 立即派发 `resize` 会在过渡过程中与 G6 缩放行为并发，需改为在布局稳定后再触发。
- 布局过渡期间临时禁用图谱交互，可减少滚轮缩放和尺寸调整的竞态。

## 变更点清单

1. 将 `AnalysisView` 的容器从纵向 `flex` 改为三行 `grid`。
2. 根据三种状态计算 `gridTemplateRows`：
   - 双区展开：`minmax(0, ${splitPercent}fr) 8px minmax(0, ${100 - splitPercent}fr)`
   - 表格折叠：`minmax(0, 1fr) 0px 32px`
   - 图谱折叠：`32px 0px minmax(0, 1fr)`
3. 图谱区和表格区内部保留 `min-h-0 overflow-hidden`，确保子内容不会撑破网格轨道。
4. 保留 `window.resize` 的 `setSize` 路径，但补充尺寸有效性和异常保护。
5. 在 `AnalysisView` 中仅在网格行高过渡结束或拖拽结束后派发一次 `resize` 事件，驱动画布同步。
6. 在布局动画或拖拽过程中临时禁用图谱区指针事件，避免 G6 wheel/zoom 与 resize 并发。

## 接口 / 数据结构 / 配置变更

- 无接口变更。
- 无数据结构变更。
- 无配置变更。

## 兼容性影响

- 对现有图谱数据、节点选中、边选中逻辑无兼容性影响。
- 对折叠/拖拽交互有正向修复，预期不影响其他页面。

## 回滚方案

1. 回退 `page.tsx` 中 `AnalysisView` 布局样式调整。
2. 回退 `FileGraphView` 中 `ResizeObserver` 和安全 resize 逻辑。
3. 重新执行前端构建确认恢复。

## 验证方案

1. 执行前端静态检查或构建，确保 TypeScript/Next 构建通过。
2. 手工验证首次折叠表格、首次折叠图谱、来回切换、拖拽分隔条后的布局是否正确。
3. 重点观察浏览器控制台是否出现 G6 resize 相关异常。
