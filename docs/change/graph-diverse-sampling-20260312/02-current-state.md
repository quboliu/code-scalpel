# 现状分析

## Neo4j 数据分布

| 标签组合 | 数量 |
|----------|------|
| `["Entity", "Function"]` | 31,039 |
| `["Entity", "Method"]` | 24,782 |
| `["Entity", "Struct"]` | 4,654 |
| `["Entity", "Package"]` | 715 |
| `["Entity", "Interface"]` | 426 |

## 关系类型分布

| 源类型 | 关系 | 目标类型 | 数量 |
|--------|------|----------|------|
| Function | CALLS | Function | 934,828 |
| Method | CALLS | Function | 580,138 |
| Function | CALLS | Method | 254,999 |
| Method | CALLS | Method | 246,261 |
| Package | CONTAINS | Function | 28,052 |
| Struct | DEFINES | Method | 16,348 |
| Package | CONTAINS | Struct | 4,654 |
| Package | CONTAINS | Method | 1,829 |
| Package | CONTAINS | Interface | 426 |

## 当前 Cypher 查询

```cypher
MATCH (n)
WHERE n.project_id = $projectId
RETURN n, elementId(n) AS eid
LIMIT $maxNodes
```

此查询无排序，Neo4j 按内部存储顺序返回，导致前 800 个全是 Function。

## 前端节点颜色问题

G6 v5 Graph 配置中 `node.style.fill: '#4f46e5'` 是全局默认值。`renderVisibleGraph()` 中虽然通过 `style.fill: typeStyle.color` 设置了 per-node 颜色，但 G6 v5 的全局样式可能覆盖 per-node 样式，需要使用函数式样式 `(d) => d.style?.fill || defaultColor` 来确保 per-node 值优先。

## 前端边样式

所有边统一使用灰色（`stroke: '#d1d5db'`），没有按关系类型区分。
