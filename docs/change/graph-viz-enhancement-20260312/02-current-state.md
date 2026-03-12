# 现状分析

## 节点类型问题根因

Neo4j 中的节点都有两个标签，例如 `["Entity", "Function"]`、`["Entity", "Method"]`。

后端 `mapNeo4jNode()` 函数（`pkg/graph/neo4j/client.go:184`）使用 `n.Labels[0]` 取第一个标签，永远得到 `"Entity"`：

```go
nodeType := "Unknown"
if len(n.Labels) > 0 {
    nodeType = n.Labels[0]  // 永远是 "Entity"
}
```

实际标签分布：
| 标签组合 | 数量 |
|----------|------|
| `["Entity", "Function"]` | 31,039 |
| `["Entity", "Method"]` | 24,782 |
| `["Entity", "Struct"]` | 4,654 |
| `["Entity", "Package"]` | 715 |
| `["Entity", "Interface"]` | 426 |

## 高亮问题

- G6 图谱配置中已定义 `node.state.selected` 和 `node.state.hover` 样式（第 551-566 行）
- 但 `handleNodeClick` 中没有调用 `graph.setElementState()` 来设置节点状态
- 点击节点只是展开/折叠邻居和显示详情面板，没有任何视觉高亮

## 搜索问题

- 搜索结果点击后调用 `showNode()` → `focusElement()`
- 只是移动视口聚焦到节点，没有设置高亮状态

## 布局持续移动

- 力导向布局 `maxIteration: 300`，`scheduleStopLayout()` 在 1200ms 后尝试停止
- 但每次 `renderVisibleGraph()` 都调用 `graph.render()` 重新开始布局迭代

## G6 组件评估

AntV G6 v5 支持：
- `setElementState()` 设置节点/边状态（selected、hover 等）
- 节点样式通过 `node.state` 配置实现状态切换
- 边高亮通过 `edge.state.highlight` 配置
- `focusElement()` 聚焦动画

结论：**G6 完全满足需求**，问题不在组件能力，而在于数据层类型错误和交互层缺少状态管理。不需要重写可视化组件。
