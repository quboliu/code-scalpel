# 交付总结

本任务已闭环。截图中的箭头和关系线异常，根因是点击符号后的聚焦态复用了全局道路/bundling 路由，并且箭头层沿 LineString 重复放置三角箭头。

## 变更内容

- `MapLibreView.tsx`
  - 新增 `lineLength()` 和 `isReadableFocusRoute()`。
  - 聚焦关系线仍优先尝试复用 `relEdge` 路由。
  - 当路由长度 / 端点直线距离超过 `1.6` 时，自动降级为符号中心之间的平滑弧线。
- `lib/style.ts`
  - 将 `focus-edge-arrow` 的 `symbol-spacing` 从 `118` 调整为 `10000`。
  - 目的：聚焦态每条关系线保留少量方向箭头，避免一条线重复出现一串三角箭头。

## 根因结论

异常不是关系数据错，也不是分析器把 `parseReadsAndWrites` 关联错了。问题在展示层：

- 后端 `relEdge` 是为全局道路和边捆绑服务的，路线会绕走廊和 gate。
- 前端聚焦态只把路由首尾替换成符号中心，中间走廊点没有重算，导致短边折返。
- MapLibre 的 `symbol-placement: line` 会沿线重复放置箭头，原 spacing 太小导致箭头刷屏。

## 验证结论

- TypeScript 检查通过。
- 前端测试通过。
- live 部署完成。
- 真实页面点击 `parseReadsAndWrites` 后，symbol 信息框打开，console error 为 0。
- 渲染统计显示 `arrowRendered=1`，重复箭头问题消失。

## 闭环结论

当前聚焦关系线更接近“当前符号和关联符号之间的说明线”，而不是复用全局道路的复杂绕行线。用户截图里的箭头重复和局部折返问题已修复。
