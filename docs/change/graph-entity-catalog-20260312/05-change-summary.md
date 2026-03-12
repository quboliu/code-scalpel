# 修改说明

## 改了什么

新增"图谱实体目录"功能，以表格形式展示项目中所有实体类型的完整清单，支持分页、搜索和关系详情查看。

## 为什么这么改

现有图谱洞察面板只展示 Top-5 热点，用户无法查看完整的实体列表和关系信息。新增目录页面满足用户按类型浏览、搜索、查看实体详情的需求。

## 改动了哪些文件

### 后端（新增 3 个 API 端点）

| 文件 | 变更 |
|------|------|
| `pkg/graph/neo4j/client.go` | 新增 `GetCatalogSummary`、`GetCatalogEntities`、`GetEntityRelations` 方法 + 相关 DTO + `propString` 辅助函数 |
| `pkg/api/graph/dto.go` | 新增 Catalog 系列 DTO（CatalogSummaryResponse、CatalogEntitiesResponse、EntityRelationsResponse 等） |
| `pkg/api/graph/service.go` | 新增 3 个 Service 方法 + catalogSummaryCache/entityRelCache 缓存 |
| `pkg/api/graph/handler.go` | 新增 3 个 Handler 方法 + 路由注册 |

### 前端（新增页面 + API 扩展）

| 文件 | 变更 |
|------|------|
| `web/app/src/lib/api.ts` | 新增 Catalog 类型定义 + 3 个 API 方法 |
| `web/app/src/app/(dashboard)/projects/[id]/graph/catalog/page.tsx` | 新增目录页面 |
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | 洞察面板增加"查看完整目录"入口链接 |

## 新增 API 端点

| 端点 | 说明 |
|------|------|
| `GET /projects/{id}/graph/catalog/summary` | 各类型实体计数 |
| `GET /projects/{id}/graph/catalog?type=&page=&page_size=&search=` | 分页实体列表 |
| `GET /projects/{id}/graph/catalog/entity/{elementId}/relations` | 实体关系详情 |

## 配置变更

无。

## 回滚预案

全部为新增代码，删除新增文件和路由注册即可回滚。

## 已知限制

- 实体列表不缓存（分页+搜索组合太多），但查询性能在 100ms 以内
- 实体关系最多返回 100 条，超大节点可能截断
- Package 等高层实体通常没有 file/line 信息
