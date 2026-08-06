# 05 交付总结

## 文档信息

- Task ID: 202606171029-ua-edge-source-study
- 任务标题: Understand Anything 线条实现源码级调研
- 日期: 2026-06-17
- 负责人: Codex

## 结论

之前 Cards 视图的线条改造没有做到源码级复刻，只是基于截图做了 MapLibre LineString 近似。若目标是“和 Understand Anything 一模一样”，当前方向不够准确，必须改为复刻它的 React Flow edge 渲染方式。

Understand Anything 的 dashboard 实际使用：

- `@xyflow/react` 作为图谱渲染层。
- 节点通过自定义 React component 渲染，并在节点顶部/底部放 `Handle`。
- 边没有自定义 `edgeTypes`，也没有自写 SVG path 组件。
- 未显式设置 edge `type` 时，React Flow 使用内置 `default` edge，即 `BezierEdge`。
- React Flow 的默认 `BezierEdge` 内部调用 `getBezierPath()`，生成 SVG path：

```text
M sourceX,sourceY C sourceControlX,sourceControlY targetControlX,targetControlY targetX,targetY
```

默认曲率是 `curvature = 0.25`。React Flow CSS 负责 `.react-flow__edge-path`、动画虚线和 label 背景。

## 源码证据

源码拉取位置：

```text
/tmp/understand-anything-src
```

关键文件：

- `understand-anything-plugin/packages/dashboard/package.json`
  - dashboard 依赖 `@xyflow/react`、`elkjs`、`d3-force`。
- `understand-anything-plugin/packages/dashboard/src/components/GraphView.tsx`
  - 代码图 overview/detail 使用 `ReactFlow`。
  - overview layer edge 只设置 `source`、`target`、`label`、`style`。
  - layer detail edge 同样只设置 `source`、`target`、`label`、`style`、`animated`。
  - 未传 `edgeTypes`，edge 对象也未设置 `type`。
- `understand-anything-plugin/packages/dashboard/src/components/KnowledgeGraphView.tsx`
  - knowledge 图也使用 `ReactFlow`。
  - edge 只根据关系类型设置 `style`、`animated`、`label`。
- `understand-anything-plugin/packages/dashboard/src/utils/layout.ts`
  - 代码图结构布局走 ELK。
  - `ELK_DEFAULT_LAYOUT_OPTIONS` 设置 `elk.edgeRouting = ORTHOGONAL`，但这是布局输入，不是最终 SVG path 自绘。
  - knowledge 图位置布局走 `d3-force`。
- 本项目已安装的 `@xyflow/react` 源码确认：
  - `builtinEdgeTypes.default = BezierEdgeInternal`。
  - `BezierEdge` 调用 `getBezierPath()`。
  - `getBezierPath()` 使用三次贝塞尔 path，默认 `curvature = 0.25`。

## UA 中不同层级的边

| 层级 | 布局 | 边生成 | 边形态 | 样式 |
| --- | --- | --- | --- | --- |
| overview layer | ELK layered | layer-to-layer 聚合 | React Flow 默认 bezier | `rgba(212,165,116,0.4)`，宽度 `min(1 + log2(count + 1), 5)`，有 count label |
| layer detail | ELK layered + containers | container/file 聚合或展开边 | React Flow 默认 bezier | 普通暖色；selected edge `rgba(212,165,116,0.8)`、`strokeWidth: 2.5`、`animated: true` |
| knowledge graph | d3-force | raw graph edge | React Flow 默认 bezier | 按 edge type 映射 stroke/opacity/dash；selected 一跳加粗、其余淡化 |

## 与当前 Cards 实现的差异

当前 Cards 视图：

- 渲染层是 MapLibre，不是 React Flow。
- 边是 GeoJSON `LineString`，由 `cardsMapLibre.ts` 预先采样成坐标数组。
- 样式是 MapLibre line layer 的 `line-width`、`line-blur`、`line-opacity`。
- 点击后通过重新生成 GeoJSON feature 标记 `selected`，再由 MapLibre filter 显示 selected edge。
- 当前实现有“共享主干 + 圆角分叉”的自研路由，但这不是 UA 的源码实现。

因此，继续在 MapLibre line layer 上调参数，最多只能“像一点”，很难做到“一模一样”。

## 推荐下一步

如果目标是视觉和交互一模一样，应停止在 MapLibre line layer 里手搓 UA edge，改成以下路线：

1. 新增 Cards React Flow renderer，或在 Cards 视图中引入独立 SVG edge overlay。
2. 复用现有 Cards layout 的包/文件坐标，但把文件卡片转换为 React Flow nodes。
3. 给每张卡片设置顶部/底部/左右 handles，或至少复刻 UA 的 top target + bottom source handle。
4. 将 file relation 转换为 React Flow edges，不显式设置 `type`，让它走默认 BezierEdge。
5. 复制 UA 的 edge style 策略：
   - 普通边弱色。
   - selected 一跳 `rgba(212,165,116,0.8)`、`strokeWidth: 2.5`、`animated: true`。
   - 非相关边 `rgba(212,165,116,0.08)`。
   - label 用 `#a39787` / `#d4a574`。
6. 用真实浏览器截图和 DOM 查询检查 `.react-flow__edge-path` 的 `d`、stroke、stroke-width、animation。

## 交付结论

本次是源码级调研交付，没有改产品代码。结论是：要“一模一样”，应复刻 UA 的 React Flow edge 渲染体系，而不是继续在 MapLibre 中近似模拟。
