# 部署与验证

## 构建检查

- Go 后端：`go build ./pkg/graph/neo4j/` + `go build ./cmd/server/` 编译通过
- 前端：`npx tsc --noEmit` TypeScript 类型检查通过
- Docker 镜像：server 和 frontend 镜像构建成功

## 部署步骤

1. 后端改动：`pkg/graph/neo4j/client.go`、`pkg/api/graph/dto.go`、`pkg/api/graph/service.go`、`pkg/api/graph/handler.go`
2. 前端改动：`web/app/src/lib/api.ts`、新增 catalog 页面、graph 页面增加入口链接
3. `docker compose build server frontend && docker compose up -d server frontend`

## API 验证结果

### 1. Catalog Summary

```
GET /projects/{id}/graph/catalog/summary
→ 返回 5 种实体类型的计数，total = 61616
   Function: 31039, Method: 24782, Struct: 4654, Package: 715, Interface: 426
```

### 2. Catalog Entities（分页列表）

```
GET /projects/{id}/graph/catalog?type=Package&page=1&page_size=5
→ 返回 5 条 Package 实体，含 element_id, name, qualified_name, properties
→ total = 715, 分页正确
```

### 3. 搜索功能

```
GET /projects/{id}/graph/catalog?type=Function&search=handler
→ 返回名称或全限定名包含 "handler" 的 Function 列表
→ 大小写不敏感
```

### 4. Entity Relations

```
GET /projects/{id}/graph/catalog/entity/{elementId}/relations
→ 返回实体详情 + 100 条关系（outgoing/incoming）
→ nil 属性正确处理为空字符串
```

## 性能验证（61,616 个实体的项目）

| 操作 | 响应时间 | 目标 |
|------|----------|------|
| Summary（各类型计数） | 31ms | < 500ms |
| Function 第 1 页（31039 条中取 20） | 84ms | < 500ms |
| Function 第 100 页（深度分页） | 31ms | < 500ms |
| 搜索 "handler" | 56ms | < 500ms |
| 实体关系（缓存命中） | 1.5ms | < 500ms |

所有查询远低于 500ms 目标，性能完全满足需求。

## 前端验证

- Catalog 页面 HTTP 200：`http://localhost:3000/projects/{id}/graph/catalog`
- 图谱页面洞察面板中"查看完整目录"链接正确跳转
