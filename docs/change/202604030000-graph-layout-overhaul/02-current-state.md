# 现状分析

## 文档信息

- Task ID: 202604030000-graph-layout-overhaul
- 日期: 2026-04-03

## 当前实现位置

### 核心文件

| 文件 | 职责 |
|------|------|
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | G6 初始化、布局配置、事件绑定、状态管理（~408 行） |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` | 类型定义、节点/边样式映射、shortenLabel（~207 行） |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/` | GraphToolbar、NodeDetailPanel、GraphContextMenu 等子组件 |

### 布局配置（page.tsx:258）

```typescript
layout: {
  type: 'force',
  preventOverlap: true,
  nodeSize: 40,
  linkDistance: 100,
  maxIteration: 300,
  minMovement: 0.5,
  damping: 0.9,
  gravity: 10
}
```

**问题**：force 布局无方向感，每次渲染位置随机，不体现代码的层级结构。

### 初始视图策略（page.tsx:196-204）

```typescript
const showTopNodes = (count: number) => {
  // 按 degree 排序取 top 20
  const degrees = new Map<string, number>()
  candidates.forEach(n => {
    degrees.set(n.id, outDegree + inDegree)
  })
  Array.from(degrees.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .forEach(([id]) => state.visibleNodes.add(id))
}
```

**问题**：
- 只按度数选节点，高度数节点互相高连接 → 毛线球
- 不考虑层级结构（Package/Class/Method 混在一起）
- 默认 20 个节点，无横向/纵向约束

### 展开逻辑（page.tsx:153-159）

```typescript
const expandNode = (nodeId: string, depth = 1) => {
  // BFS 展开，只按 depth 控制
  (state.edgesBySource.get(nodeId) || []).forEach(e => {
    state.visibleNodes.add(e.target)
    if (depth > 1) expandNode(e.target, depth - 1)
  })
}
```

**问题**：无 fan-out 限制，一个有 30 个 Method 的 Struct 展开后直接爆屏。

### 节点尺寸（page.tsx:142, types.ts）

| 形状 | 当前尺寸 | 标签 |
|------|---------|------|
| circle | 32px | fontSize=10, maxLen=20 |
| rect | 40×28px | fontSize=10, maxLen=20 |
| diamond | 36px | fontSize=10, maxLen=20 |

**问题**：节点太小，标签字号太小，密集时无法辨认。

### 数据流

```
Neo4j → Go API (采样 800 节点) → REST → React Query → buildGraphState() → showTopNodes(20) → renderVisibleGraph() → G6 force layout
```

## 已确认的前序原则（不可违反）

1. **交互模型**：左键选中、右键菜单、双击聚焦、画布空白取消（来自 202603130445）
2. **类型决定视觉**：shape 和 color 由节点 type 决定，不按 package（来自 202603112302）
3. **画布最大化**：无固定 sidebar，右侧面板按需弹出（来自 202603181045）
4. **多样性采样**：后端按类型分配采样配额（来自 202603112234）
5. **组件职责分离**：子组件通过 props 接收数据，图引擎逻辑留在 page（来自 202603161600）
