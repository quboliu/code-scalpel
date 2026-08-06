# 02 现状分析

## UA 参考实现

UA `NodeTooltip.tsx`：

- 通过 React Flow 节点 `data-id` 查找 DOM。
- 监听 `mouseenter`、`mouseleave`、`mousemove`。
- 使用 fixed 定位，跟随鼠标。
- 展示 node type、label、incoming/outgoing/total connections、summary、tags。

## Cards 当前状态

- `CardsGraphCanvas` 已经集中承载 React Flow。
- `CardsNodes.tsx` 内部有 `title` 属性，但这是浏览器原生提示，不可控且无法展示结构化数据。
- `CardsGraphCanvas` 已接收当前可见 `nodes` 和 `edges`，因此可以在当前视图层计算入/出边统计。
- 当前节点点击逻辑由 `CardsGraphView` 的 `onNodeClick` 负责，不应被 tooltip 影响。

## 差距

- 缺少 UA 式 fixed glass tooltip。
- 缺少 hover 时的 in/out/total 连接统计。
- 缺少关系类型标签快速预览。

## 关键约束

- Tooltip 必须以当前可见 graph 为事实源。
- 不应使用全局模型关系重新解释当前视图。
- 不应吞掉节点点击事件。
