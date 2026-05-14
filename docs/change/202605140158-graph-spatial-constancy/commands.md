# 命令与工具记录

## 文档信息

- Task ID: 202605140158-graph-spatial-constancy
- 日期: 2026-05-14

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 取 task-id 时间戳 | ✅ 202605140158 |
| 2 | `grep -rn 'layout' GraphRenderer.tsx` | 核实现有 layout 实现，写准现状分析 | ✅ 确认 resolveLayout / setLayout / 6 种布局 |
| 3 | `grep -rn 'GetProjectGraph' pkg/graph/neo4j/client.go` | 核实后端分层抽样行为 | ✅ client.go:71 GetProjectGraph(maxNodes) |
| 4 | `mkdir -p docs/change/202605140158-graph-spatial-constancy` | 创建 task 目录 | ✅ |

## 实施阶段命令

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 5 | grep G6 v5 节点 x/y、layout 可选性 | 确认固定坐标可行性 | ✅ layout?: 可选；node style.x/y 存在 |
| 6 | ls `@antv/layout/lib` | 查有无 preset/fixed 布局 | ❌ 无 → 固定坐标靠"省略 layout" |
| 7 | grep G6 viewport API（getZoom/zoomTo/getCanvasByViewport/getSize） | M1 连续缩放 + 视口换算 | ✅ 齐全 |
| 8 | grep G6 事件 `aftertransform` | 视口变化监听点 | ✅ graph.d.ts AFTER_TRANSFORM |
| 9 | `npx vitest run world-layout.test.ts` | 坐标引擎单测 | ✅ 8/8 |
| 10 | `npx vitest run lod-policy.test.ts` | LOD 单测 | ✅ 8/8 |
| 11 | `npx tsc --noEmit`（×3，每切片一次） | 类型检查 | ✅ Exit 0 |
| 12 | `npx vitest run src/__tests__/` | 全套回归 | ⚠️ 47/48（剩 1 预存在 shortenLabel） |
| 13 | `git commit + push`（5cc4c11 / 23df230 / 171c86f） | 三切片入库 | ✅ |
