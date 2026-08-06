# 方案设计

## 最终方案

- 将 `diffOverlay` 从 `CardsGraphView` 传到 `CardsSidebar`。
- `CardsSidebar` 再传给 `ProjectOverviewPanel`。
- `ProjectOverviewPanel` 在顶部导览卡之后渲染 Diff 摘要卡。

## 展示内容

- changed nodes
- affected nodes
- impacted relations
- unmapped files
- 变更文件列表，最多 5 个
- 受影响架构层列表，最多 5 个

## 兼容性

- 只有 `diffOverlay.changedNodeIds.size > 0` 时展示。
- 不影响 selection info、files、trail、learn、deep dive 面板。

## 验证

- 单测可覆盖 `ProjectOverviewPanel` 在有/无 diff overlay 时的 DOM。
- 真实浏览器使用 `diffFiles=pkg/agent/tool.go` 验证 `ua-cards-diff-summary` 可见。
