# 方案设计

## 1. 多样化节点取样（后端）

改用 UNION 查询，按类型分配配额：

```cypher
MATCH (n:Package) WHERE n.project_id = $projectId RETURN n, elementId(n) AS eid LIMIT $pkgLimit
UNION ALL
MATCH (n:Interface) WHERE n.project_id = $projectId RETURN n, elementId(n) AS eid LIMIT $ifaceLimit
UNION ALL
MATCH (n:Struct) WHERE n.project_id = $projectId RETURN n, elementId(n) AS eid LIMIT $structLimit
UNION ALL
MATCH (n:Method) WHERE n.project_id = $projectId RETURN n, elementId(n) AS eid LIMIT $methodLimit
UNION ALL
MATCH (n:Function) WHERE n.project_id = $projectId RETURN n, elementId(n) AS eid LIMIT $funcLimit
```

配额分配策略（以 maxNodes=800 为例）：
- Package: min(全部, 15%) = ~120
- Interface: min(全部, 10%) = ~80
- Struct: min(全部, 20%) = ~160
- Method: min(全部, 25%) = ~200
- Function: 剩余配额 = ~240

这样确保各类型都有代表性覆盖。

## 2. 节点颜色修复（前端）

G6 v5 的 `node.style.fill` 改为函数式，从节点数据中读取颜色：

```typescript
node: {
    style: {
        fill: (d: any) => d.style?.fill || '#94a3b8',
        size: (d: any) => d.style?.size || 32,
    },
}
```

## 3. 边样式区分（前端）

按关系类型设置不同颜色：

| 关系类型 | 颜色 | 含义 |
|----------|------|------|
| CALLS | `#94a3b8`（灰色） | 函数调用 |
| CONTAINS | `#7c3aed`（紫色） | 包含关系 |
| DEFINES | `#0891b2`（青色） | 定义关系 |

边数据中添加 `style.stroke` 颜色，全局边样式用函数式读取。
在图例中增加边类型说明。

## 变更点清单

| 文件 | 变更 |
|------|------|
| `pkg/graph/neo4j/client.go` | 节点查询改为 UNION 分类型取样 |
| `web/app/.../graph/page.tsx` | 节点/边颜色函数式渲染 + 边类型图例 |
