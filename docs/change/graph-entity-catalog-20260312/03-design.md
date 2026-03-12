# 方案设计

## 整体架构

```
前端 Catalog 页面
  ├── 请求各类型计数 → GET /graph/catalog/summary
  ├── 切换标签页 → GET /graph/catalog?type=Function&page=1&page_size=20&search=xxx
  └── 点击实体行 → GET /graph/catalog/entity/{elementId}/relations
         │
         ▼
    Graph Service（缓存层）
         │ cache miss
         ▼
    Neo4j Client（Cypher 查询）
```

## 新增 API 端点

### 1. 目录概要（各类型计数）

```
GET /projects/{id}/graph/catalog/summary
```

响应：
```json
{
  "counts": [
    { "type": "Package", "count": 12 },
    { "type": "Function", "count": 156 },
    { "type": "Method", "count": 89 },
    ...
  ],
  "total": 423
}
```

Cypher 查询：
```cypher
MATCH (n:Entity)
WHERE n.project_id = $projectId
WITH [label IN labels(n) WHERE label <> 'Entity'][0] AS type
RETURN type, count(*) AS count
ORDER BY count DESC
```

缓存：复用版本化缓存，TTL 10 分钟。

### 2. 实体分页列表

```
GET /projects/{id}/graph/catalog?type=Function&page=1&page_size=20&search=handleUser
```

参数：
- `type`（必填）：实体类型，如 Package, Function, Method
- `page`（默认 1）
- `page_size`（默认 20，最大 100）
- `search`（可选）：按 name 或 qualified_name 模糊匹配

响应：
```json
{
  "type": "Function",
  "items": [
    {
      "element_id": "4:xxx:123",
      "name": "handleUserLogin",
      "qualified_name": "auth.handleUserLogin",
      "file": "pkg/auth/handler.go",
      "start_line": 42,
      "end_line": 78,
      "properties": { ... }
    }
  ],
  "total": 156,
  "page": 1,
  "page_size": 20
}
```

Cypher 查询（以 Function 为例）：
```cypher
MATCH (n:Function)
WHERE n.project_id = $projectId
  AND ($search = '' OR n.name CONTAINS $search OR n.qualified_name CONTAINS $search)
RETURN elementId(n) AS element_id,
       n.name AS name,
       n.qualified_name AS qualified_name,
       n.file AS file,
       n.start_line AS start_line,
       n.end_line AS end_line,
       properties(n) AS properties
ORDER BY n.qualified_name ASC
SKIP $skip LIMIT $limit
```

计数查询（同条件）：
```cypher
MATCH (n:Function)
WHERE n.project_id = $projectId
  AND ($search = '' OR n.name CONTAINS $search OR n.qualified_name CONTAINS $search)
RETURN count(n) AS total
```

缓存：不缓存分页列表（组合太多），但底层 Neo4j 索引保证查询性能在典型规模下 < 100ms。
概要计数缓存 10 分钟。

### 3. 实体关系详情

```
GET /projects/{id}/graph/catalog/entity/{elementId}/relations
```

响应：
```json
{
  "entity": {
    "element_id": "4:xxx:123",
    "name": "handleUserLogin",
    "qualified_name": "auth.handleUserLogin",
    "type": "Function",
    "file": "pkg/auth/handler.go",
    "start_line": 42,
    "end_line": 78,
    "properties": { ... }
  },
  "relations": [
    {
      "direction": "outgoing",
      "relation_type": "CALLS",
      "target_element_id": "4:xxx:456",
      "target_name": "validateToken",
      "target_qualified_name": "auth.validateToken",
      "target_type": "Function",
      "target_file": "pkg/auth/token.go"
    },
    {
      "direction": "incoming",
      "relation_type": "CALLS",
      "target_element_id": "4:xxx:789",
      "target_name": "ServeHTTP",
      "target_qualified_name": "server.ServeHTTP",
      "target_type": "Method",
      "target_file": "cmd/server/main.go"
    }
  ]
}
```

Cypher 查询：
```cypher
// 实体本身
MATCH (n)
WHERE n.project_id = $projectId AND elementId(n) = $elementId
RETURN n, labels(n) AS labels

// 关系（出边 + 入边，合并查询）
MATCH (n)
WHERE n.project_id = $projectId AND elementId(n) = $elementId
CALL {
  WITH n
  MATCH (n)-[r]->(m)
  WHERE m.project_id = $projectId
  RETURN 'outgoing' AS direction, type(r) AS relation_type, m, elementId(m) AS mid, labels(m) AS mlabels
  UNION ALL
  WITH n
  MATCH (n)<-[r]-(m)
  WHERE m.project_id = $projectId
  RETURN 'incoming' AS direction, type(r) AS relation_type, m, elementId(m) AS mid, labels(m) AS mlabels
}
RETURN direction, relation_type, mid, m.name, m.qualified_name, mlabels, m.file
ORDER BY direction, relation_type, m.qualified_name
LIMIT 100
```

缓存：版本化缓存，TTL 2 分钟。

## 性能策略

| 策略 | 说明 |
|------|------|
| 服务端分页 | 每次查询最多返回 100 条，避免一次性加载数千条 |
| Neo4j 索引 | 利用已有的 label+project_id 索引，过滤后结果集有限 |
| 概要计数缓存 | 各类型计数缓存 10 分钟，避免重复聚合查询 |
| 版本化失效 | 分析完成后版本变更 → 缓存自动失效 → 新数据自动加载 |
| 关系查询限制 | 单实体关系最多返回 100 条，防止超大节点拖慢查询 |
| 前端懒加载 | 切换标签页时才请求该类型数据 |

## 前端设计

### 页面入口

从图谱页面洞察面板中增加"查看完整目录"按钮，跳转到 `/projects/{id}/graph/catalog`。

### 页面布局

```
┌─────────────────────────────────────────────────────────┐
│  ← 返回图谱  │  图谱实体目录                    🔍 搜索   │
├─────────────────────────────────────────────────────────┤
│ [Package(12)] [Function(156)] [Method(89)] [Struct(34)] │
│ [Interface(8)] [File(45)] [Class(0)] [Variable(23)] ... │
├─────────────────────────────────────────────────────────┤
│ 名称          │ 全限定名            │ 文件         │ 行号  │
│─────────────────────────────────────────────────────────│
│ handleLogin   │ auth.handleLogin    │ handler.go   │ 42-78 │
│ validateToken │ auth.validateToken  │ token.go     │ 12-35 │
│ ...           │                     │              │       │
├─────────────────────────────────────────────────────────┤
│                   ◁ 1  2  3  4  5 ▷                     │
└─────────────────────────────────────────────────────────┘
```

点击行展开关系面板：
```
│ ▼ handleLogin  │ auth.handleLogin  │ handler.go │ 42-78 │
│   ┌─────────────────────────────────────────────────┐   │
│   │ 出边关系                                         │   │
│   │  CALLS → validateToken (Function) token.go       │   │
│   │  CALLS → hashPassword (Function) crypto.go       │   │
│   │ 入边关系                                         │   │
│   │  CALLS ← ServeHTTP (Method) main.go              │   │
│   │  CALLS ← handleAuth (Function) middleware.go     │   │
│   └─────────────────────────────────────────────────┘   │
```

## 变更点清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/graph/neo4j/client.go` | 新增方法 | GetCatalogSummary, GetCatalogEntities, GetEntityRelations |
| `pkg/api/graph/dto.go` | 新增类型 | CatalogSummary, CatalogEntity, EntityRelation 等 DTO |
| `pkg/api/graph/service.go` | 新增方法 | GetCatalogSummary, GetCatalogEntities, GetEntityRelations |
| `pkg/api/graph/handler.go` | 新增 handler | GetCatalogSummary, GetCatalogEntities, GetEntityRelations |
| `web/app/src/lib/api.ts` | 扩展 | 新增 catalog 相关 API 方法和类型 |
| `web/app/src/app/(dashboard)/projects/[id]/graph/catalog/page.tsx` | 新增 | 目录页面 |
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | 修改 | 添加"查看完整目录"入口 |

## 回滚方案

全部为新增代码和新增路由，删除新增文件和路由注册即可回滚，不影响现有功能。

## 兼容性影响

无。全部为新增端点和新增页面，不修改现有接口。
