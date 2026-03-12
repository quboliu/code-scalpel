# 现状分析

## 后端 API 现状

以下 API 已实现且可用：

| API | 路径 | 说明 |
|-----|------|------|
| 类型汇总 | `GET /projects/{id}/graph/catalog/summary` | 返回各实体类型及其数量 |
| 分页实体列表 | `GET /projects/{id}/graph/catalog` | 按类型分页查询实体，支持搜索参数 |
| 实体关系 | `GET /projects/{id}/graph/catalog/entity/{elementId}/relations` | 返回指定实体的所有关联关系 |

## 前端 API 客户端现状

前端 API 客户端已封装以下方法：

- `api.graph.catalogSummary(projectId)` — 获取类型汇总
- `api.graph.catalogEntities(projectId, params)` — 获取分页实体列表
- `api.graph.entityRelations(projectId, elementId)` — 获取实体关联关系

## 前端页面现状

- 图谱页面（`/projects/{id}/graph`）侧边栏包含"完整目录"链接，指向 `/projects/{id}/graph/catalog`
- **该目录页面尚未实现**，用户点击后收到 404 错误
- 不存在 `web/app/src/app/(dashboard)/projects/[id]/graph/catalog/` 目录或页面文件

## 数据模型现状

- Go 分析器已支持 Field 提取，生成 `FIELD` 类型节点
- Struct 到 Field 的关系通过 `CONTAINS` 边表示
- Neo4j 中已存储 FIELD 节点和 CONTAINS 边数据
- 嵌入字段通过 `EMBEDS` 边表示

## 关键代码路径

- 图谱页面：`web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx`
- API 客户端：`web/app/src/lib/api.ts`（包含 graph 相关 API 调用封装）
- UI 组件库：`web/app/src/components/ui/`（shadcn 组件）

## 已知问题

- 目录链接已存在于侧边栏但目标页面缺失，导致用户体验断裂
- 无前端对 CONTAINS 关系的层级展示先例，需新建展开/折叠交互

## 可能受影响的上下游

- 图谱侧边栏中的链接（上游）：链接已存在，页面实现后即可正常跳转
- 无其他下游依赖
