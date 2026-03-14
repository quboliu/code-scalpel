# 方案设计

## 1. 修复节点类型提取（后端）

`pkg/graph/neo4j/client.go` 中 `mapNeo4jNode()` 函数修改为：从标签列表中选取**非 "Entity" 的第一个标签**作为类型，回退到 "Entity"。

```go
nodeType := "Entity"
for _, label := range n.Labels {
    if label != "Entity" {
        nodeType = label
        break
    }
}
```

此修改同时影响 graph API 和 catalog API（共用同一个映射函数），catalog API 此前不受影响是因为它的 Cypher 查询直接用 `MATCH (n:Function)` 按标签匹配。

## 2. 节点点击高亮（前端）

在 `handleNodeClick` 中：
- 调用 `graph.setElementState()` 给点击的节点设置 `selected` 状态
- 清除上一个选中节点的 `selected` 状态
- 用 `lastFocusedNodeRef` 跟踪当前选中节点

在 `showNode` 中（搜索结果点击时调用）：
- 同样设置 `selected` 状态

增强 `selected` 状态样式使其更醒目（更大的光晕效果）。

## 3. 搜索结果高亮

搜索结果点击后已调用 `showNode()`，在 `showNode` 中统一处理高亮，无需额外改动。

## 4. 节点详情面板类型显示

类型显示的代码 `detail.node.type || t('common.unknown')` 已正确实现，只是因为后端返回的 type 始终是 "Entity"。修复后端后此问题自动解决。

## 变更点清单

| 文件 | 变更 |
|------|------|
| `pkg/graph/neo4j/client.go` | `mapNeo4jNode()` 修改标签选取逻辑 |
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | 节点选中高亮状态管理 |
