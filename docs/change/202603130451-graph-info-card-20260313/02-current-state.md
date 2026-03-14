# 现状分析

## 当前统计展示
- header 中 3 个 Badge：总节点数、总边数、可见节点数
- 左侧 Insights 面板中有全局 summary（packages/functions/methods/calls/reads/writes），但这些来自后端 API，是全量数据而非当前可见图的统计

## 当前 stats 状态
```typescript
const [stats, setStats] = useState({ totalNodes: 0, totalEdges: 0, visibleNodes: 0 })
```
只有三个字段，且 `totalEdges` 和 `totalNodes` 是全量数据。

## updateStats 函数
```typescript
const updateStats = () => {
    const state = graphStateRef.current
    setStats({
        totalNodes: state.allNodes.length,
        totalEdges: state.allEdges.length,
        visibleNodes: state.visibleNodes.size,
    })
}
```
每次 `renderVisibleGraph` 调用后都会触发 `updateStats`，所以只需扩展这个函数即可实现实时更新。

## 可用的数据
- `graphStateRef.current.allNodes` — 全部节点（含 type、package 等）
- `graphStateRef.current.allEdges` — 全部边（含 label 类型）
- `graphStateRef.current.visibleNodes` — 当前可见节点 ID 集合
- `graphStateRef.current.nodeMap` — 节点 ID → KGNode
- `graphStateRef.current.edgesBySource/Target` — 边索引
