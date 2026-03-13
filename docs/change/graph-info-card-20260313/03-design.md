# 方案设计

## 最终方案

### 扩展 stats 状态
将 stats 从 3 个字段扩展为包含详细统计的对象：

```typescript
type GraphStats = {
    totalNodes: number
    totalEdges: number
    visibleNodes: number
    visibleEdges: number
    nodeTypeDistribution: { type: string; count: number; color: string }[]
    edgeTypeDistribution: { type: string; count: number; color: string }[]
    packageDistribution: { name: string; count: number }[]
    avgDegree: number
    maxInDegree: { nodeId: string; label: string; degree: number } | null
    maxOutDegree: { nodeId: string; label: string; degree: number } | null
    isolatedNodes: number
    density: number
}
```

所有统计基于**当前可见图**计算，图变化时自动更新。

### 左侧面板新增信息卡

1. **图概览卡**（在 Controls 和 Insights 之间）
   - 当前可见节点/边数量
   - 图密度、平均度、孤立节点数
   - 最大入度/出度节点

2. **节点类型分布表**（可折叠）
   - 类型名 | 颜色标识 | 数量 | 百分比

3. **边类型分布表**（可折叠）
   - 类型名 | 颜色标识 | 数量 | 百分比

4. **包分布表**（可折叠）
   - 包名 | 节点数 | 百分比

5. **节点列表**（可折叠，默认折叠）
   - ID | 名称 | 类型 | 包 | 入度 | 出度

6. **边列表**（可折叠，默认折叠）
   - 源 | 目标 | 类型

### 响应式更新
`updateStats()` 已在每次 `renderVisibleGraph()` 后调用，只需扩展其计算逻辑。

## 变更点清单
1. 扩展 `stats` 状态类型和初始值
2. 扩展 `updateStats()` 函数计算详细统计
3. 在左侧面板新增图统计信息卡（在 Controls 之后、Insights 之前）
4. header 中的统计用新的 stats 字段

## 回滚方案
回退本次 commit 即可
