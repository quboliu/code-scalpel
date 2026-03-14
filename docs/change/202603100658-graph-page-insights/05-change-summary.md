# 05 修改说明

## 文档信息

- Task ID: `202603100658-graph-page-insights`
- 需求标题: 图谱页面增加基于图库数据的预览分析洞察
- 日期: 2026-03-10
- 负责人: Codex

## 1. 改了什么

- 新增图谱洞察接口：
  - `GET /api/v1/projects/:id/graph/insights`
- 后端直接基于 Neo4j 聚合：
  - 热点库
  - 热点包
  - 热点文件
  - 热点函数
- 图谱页左侧控制面板新增 “Graph Insights / 图谱洞察” 区域
- 新增图谱洞察短时缓存
- 对现有 graph service 做了小幅重构，抽出项目访问校验与版本键构建逻辑

## 2. 为什么这么改

- 纯图谱浏览对大项目不够友好
- 预览分析更适合用户快速定位高价值区域
- 将洞察单独做成 API，比继续塞进 `/graph` 响应更清晰，也更便于后续扩展

## 3. 改动文件清单

- [dto.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/dto.go)
- [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go)
- [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/handler.go)
- [client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go)
- [api.ts](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/api.ts)
- [page.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx)
- [graph.module.css](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/projects/[id]/graph/graph.module.css)
- [i18n.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/i18n.tsx)

## 4. 配置 / 接口 / 数据变更

### 4.1 接口变更

- 新增：
  - `GET /api/v1/projects/:id/graph/insights`

### 4.2 配置变更

- 无

### 4.3 数据变更

- 无数据库 schema 变更
- Neo4j 为只读查询增强

## 5. 风险与回滚

- 风险：
  - 洞察查询在大项目上会比普通图查询更重
  - 热点函数点击时，若当前裁剪图未包含该节点，图中定位可能无效果
- 回滚方式：
  1. 回退 `graph/insights` API 与 Neo4j 查询
  2. 回退图谱页洞察区域
  3. 重建并重启 `server` 与 `frontend`

## 6. 已知限制

- 当前“热点库”是基于包命名空间分组推导出来的，不是独立 `Library` 节点
- 当前“热点文件”是基于实体节点的 `file` 属性聚合，因为图库里没有 `File` 节点
- 当前项目中 `REFERENCES` 为 `0`，所以热点结果主要由调用关系驱动
