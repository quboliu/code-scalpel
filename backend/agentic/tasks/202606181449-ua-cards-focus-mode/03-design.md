# 方案设计

## 候选方案

### 方案 A：只加强 dim，不删除非邻居节点

优点：改动最小。缺点：这不是 UA Focus mode，用户仍然会看到大量背景节点。

### 方案 B：在 `CardsGraphView` 中新增 focus 子图过滤

优点：复用现有可见节点和边计算，行为接近 UA；不影响底层数据模型。缺点：需要梳理 search/path/tour 与 focus 的叠加顺序。

## 最终方案

采用方案 B。

## 核心规则

1. `focusedNodeId` 是 Cards 结构视图的局部状态。
2. Focus 在既有 filters、package detail 展开、边投影之后执行。
3. 如果 focus 节点在当前可见节点集合中，则保留该节点 + 当前可见边的一跳邻居。
4. 如果 focus 节点不在当前可见节点集合中，自动清空 focus。
5. 领域模式暂不使用 focus；切换或返回结构视图时 focus 状态可保留，但只影响结构画布。
6. 画布 hint 和 Path Finder 使用 focus 后的 visible nodes/edges。

## 实施切片

1. 在 `cardsVisibleGraph` 新增 `focusVisibleGraph` 纯函数，输入 nodes/edges/focusedNodeId，输出过滤后的 nodes/edges。
2. 在 `CardsGraphView` 增加 `focusedNodeId` 状态并接入 `focusVisibleGraph`。
3. `InfoPanel` 增加 Focus/Unfocus 按钮。
4. `CardsGraphCanvas` 增加 focus 浮层和退出回调。
5. locale 增加中英文文案。
6. 单测和浏览器验证。

## 数据结构变更

无后端数据结构变更。前端新增本地状态：

```ts
const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null)
```

## 兼容性

- 原地图视图不受影响。
- Cards 领域模式不受影响。
- 默认 `focusedNodeId = null`，现有结构视图行为保持不变。

## 回滚

可回滚本任务提交；本任务不改变后端接口和持久化数据。

## 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-visible-graph.test.ts src/__tests__/codesets/ua-cards-domain-mode.test.ts`
- `npx tsc --noEmit`
- `npm run build`
- 部署 3000 后用 `frontend-verify`：
  - 搜索并选中一个节点。
  - 点击 Focus。
  - 确认可见节点数减少、focus 浮层出现。
  - 点击浮层取消，确认节点数恢复。
