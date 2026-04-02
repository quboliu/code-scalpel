# 方案设计

## 文档信息

- Task ID: 202604030000-graph-layout-overhaul
- 日期: 2026-04-03

## 候选方案对比

| 方案 | 布局 | 优点 | 缺点 |
|------|------|------|------|
| A: dagre 层次化 | G6 内置 dagre | 方向感强，层级清晰，稳定 | 环形引用需处理，不适合无向图 |
| B: 树形布局 | G6 内置 dendrogram/mindmap | 严格树结构 | 代码图不是严格树，需大量裁边 |
| C: force + 层级约束 | force 加 y 轴约束 | 保留 force 弹性 | 实现复杂，不够稳定 |

**选择方案 A（dagre 层次化布局）**，理由：
- 代码知识图谱有天然的有向层级：Package → File/Class/Struct → Method/Function → Variable/Field
- dagre 专为有向无环图设计，处理环形引用的能力也足够（自动打破环）
- G6 v5 原生支持，无需额外依赖
- 布局结果确定性高（相同数据 → 相同位置）

## 最终方案

### 一、布局算法改造

**变更点**：`page.tsx` 中的 `layout` 配置

```typescript
// 从
layout: { type: 'force', preventOverlap: true, nodeSize: 40, linkDistance: 100, ... }

// 改为
layout: {
  type: 'dagre',
  rankdir: 'TB',          // Top → Bottom 方向
  nodesep: 60,            // 同层节点间距（横向）
  ranksep: 80,            // 层间距（纵向）
  align: 'UL',            // 上左对齐
}
```

**移除** `scheduleStopLayout` 和 `stopLayoutTimerRef` 逻辑（dagre 是一次性计算，不需要定时停止）。

### 二、初始视图策略改造

**变更点**：替换 `showTopNodes(count)` 为 `showHierarchicalView()`

策略：
1. 第一层：取所有 Package 节点（如果 > 5 个，取度数最高的 5 个，剩余折叠为 "+N packages"）
2. 第二层：每个 Package 下取其直接 CONTAINS 的 Class/Struct/Interface（每个 Package 下最多 5 个，多余折叠）
3. 连接第一层和第二层之间的 CONTAINS 边
4. 总节点数控制在 ~30 以内（5 packages × 5 children + 5 package 自身 + 可能的 "+N more" 虚拟节点）

```typescript
const showHierarchicalView = () => {
  const state = graphStateRef.current
  state.visibleNodes.clear()
  state.expandedNodes.clear()

  // 1. 找所有 Package 节点
  const packages = state.allNodes.filter(n => n.type === 'Package')
  const topPackages = pickTopN(packages, MAX_HORIZONTAL) // MAX_HORIZONTAL = 5
  
  // 如果 Package 超过 5 个，创建 "+N more" 虚拟节点
  if (packages.length > MAX_HORIZONTAL) {
    addOverflowNode('packages-overflow', packages.length - MAX_HORIZONTAL, 'Package')
  }

  // 2. 每个 Package 展开直接子节点（CONTAINS 边），最多 5 个
  topPackages.forEach(pkg => {
    state.visibleNodes.add(pkg.id)
    const children = getDirectChildren(pkg.id, ['Class', 'Struct', 'Interface', 'File'])
    const topChildren = pickTopN(children, MAX_HORIZONTAL)
    topChildren.forEach(c => state.visibleNodes.add(c.id))
    
    if (children.length > MAX_HORIZONTAL) {
      addOverflowNode(`${pkg.id}-overflow`, children.length - MAX_HORIZONTAL, pkg.id)
    }
  })

  renderVisibleGraph()
}
```

### 三、展开 fan-out 控制

**变更点**：修改 `expandNode()` 函数

```typescript
const MAX_HORIZONTAL = 5 // 横向上限

const expandNode = (nodeId: string, depth = 1) => {
  if (depth <= 0) return
  const state = graphStateRef.current
  state.expandedNodes.add(nodeId)

  // 收集所有子节点（outgoing + incoming）
  const outChildren = (state.edgesBySource.get(nodeId) || [])
    .map(e => e.target)
    .filter(id => !state.visibleNodes.has(id))
  
  const inChildren = (state.edgesByTarget.get(nodeId) || [])
    .map(e => e.source)
    .filter(id => !state.visibleNodes.has(id))

  const allChildren = [...new Set([...outChildren, ...inChildren])]
  
  // 取 top N，多余的创建 overflow 节点
  const visible = allChildren.slice(0, MAX_HORIZONTAL)
  visible.forEach(id => {
    state.visibleNodes.add(id)
    if (depth > 1) expandNode(id, depth - 1)
  })

  if (allChildren.length > MAX_HORIZONTAL) {
    addOverflowNode(
      `${nodeId}-overflow`,
      allChildren.length - MAX_HORIZONTAL,
      nodeId,
      allChildren.slice(MAX_HORIZONTAL) // 存储隐藏的节点 ID
    )
  }
}
```

### 四、"+N more" 虚拟节点机制

**新增数据结构**：

```typescript
// types.ts 新增
type OverflowNode = {
  id: string              // e.g. "pkg1-overflow"
  parentId: string        // 父节点 ID
  hiddenCount: number     // 隐藏的节点数量
  hiddenNodeIds: string[] // 隐藏的节点 ID 列表
  batchIndex: number      // 当前已展示到第几批
}
```

**渲染样式**：
- 形状：圆角矩形
- 颜色：#e2e8f0（浅灰）
- 标签："+12 more"
- 点击行为：加载下一批 5 个节点，更新 overflow 节点的 count

**点击处理**：

```typescript
const handleOverflowClick = (overflowNodeId: string) => {
  const overflow = overflowNodes.get(overflowNodeId)
  const nextBatch = overflow.hiddenNodeIds.slice(0, MAX_HORIZONTAL)
  const remaining = overflow.hiddenNodeIds.slice(MAX_HORIZONTAL)
  
  nextBatch.forEach(id => state.visibleNodes.add(id))
  
  if (remaining.length > 0) {
    // 更新 overflow 节点
    overflow.hiddenNodeIds = remaining
    overflow.hiddenCount = remaining.length
  } else {
    // 移除 overflow 节点
    removeOverflowNode(overflowNodeId)
  }
  
  renderVisibleGraph()
}
```

### 五、节点尺寸调整

**变更点**：`types.ts` 中的尺寸常量 + `page.tsx` 中的样式配置

| 属性 | 旧值 | 新值 |
|------|------|------|
| circle 尺寸 | 32px | 48px |
| rect 尺寸 | 40×28px | 64×40px |
| diamond 尺寸 | 36px | 52px |
| labelFontSize | 10 | 13 |
| shortenLabel maxLen | 20 chars | 25 chars |
| dagre nodesep | — | 60px |
| dagre ranksep | — | 80px |

### 六、Toolbar 适配

- **移除** depth slider（1-5）：dagre 层次化布局下，depth 由展开操作自然决定，不需要全局 slider
- **保留** package filter、search、reset
- **reset 行为**：回到 `showHierarchicalView()` 初始状态

## 变更点清单

| # | 文件 | 变更 |
|---|------|------|
| 1 | `page.tsx` | 布局从 force 改为 dagre |
| 2 | `page.tsx` | `showTopNodes()` → `showHierarchicalView()` |
| 3 | `page.tsx` | `expandNode()` 加 fan-out 上限 + overflow 节点 |
| 4 | `page.tsx` | 新增 `handleOverflowClick()` |
| 5 | `page.tsx` | 移除 `scheduleStopLayout` / `stopLayoutTimerRef` |
| 6 | `types.ts` | 新增 `OverflowNode` 类型 |
| 7 | `types.ts` | 调整节点尺寸常量 |
| 8 | `types.ts` | `shortenLabel` maxLen 从 20 → 25 |
| 9 | `page.tsx` renderVisibleGraph | overflow 节点渲染逻辑 |
| 10 | `GraphToolbar` | 移除 depth slider |

## 兼容性影响

- **交互模型**：不变（左键/右键/双击/画布点击）
- **节点类型样式**：不变（shape/color 映射保留）
- **后端 API**：不变
- **侧边栏**：不变（Insights/NodeDetail）
- **上下文菜单**：不变，但"展开邻居"操作现在会受 fan-out 限制

## 回滚方案

将 `layout` 配置改回 `type: 'force'`，恢复 `showTopNodes(20)` 和原始 `expandNode()` 即可。所有变更集中在前端 2 个文件 + 1 个组件。

## 验证方案

1. 初始加载：确认图呈 TB 层次结构，顶层为 Package
2. 横向计数：任意层级节点数 ≤ 5
3. 展开验证：右键展开一个有大量子节点的 Struct，确认 ≤ 5 个 + "+N more"
4. overflow 点击：点击 "+N more" 确认加载下一批
5. 交互回归：左键选中、右键菜单、双击聚焦功能正常
6. 大图性能：加载 500+ 节点的项目，展开多层后无明显卡顿
