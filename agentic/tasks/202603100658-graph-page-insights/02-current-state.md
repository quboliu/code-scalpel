# 02 现状分析

## 文档信息

- Task ID: `202603100658-graph-page-insights`
- 需求标题: 图谱页面增加基于图库数据的预览分析洞察
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口:
  - [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/handler.go)
- 关键服务:
  - [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go)
- 关键页面:
  - [page.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx)
- 配置位置:
  - 无额外配置

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/handler.go) | 图谱 HTTP 入口 | 是 |
| [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go) | 图谱业务层与缓存 | 是 |
| [dto.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/dto.go) | 图谱响应结构 | 是 |
| [client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go) | Neo4j 读查询 | 是 |
| [page.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx) | 图谱页 UI 与交互 | 是 |
| [graph.module.css](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/projects/[id]/graph/graph.module.css) | 图谱页样式 | 是 |
| [api.ts](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/api.ts) | 前端 API 类型与调用 | 是 |
| [i18n.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/i18n.tsx) | 图谱页文案 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户打开图谱页
  -> web graph page
  -> GET /api/v1/projects/:id/graph
  -> graph.Service.GetProjectGraph()
  -> neo4j.Client.GetProjectGraph()
  -> 返回 nodes / edges
```

### 2.2 关键调用说明

- 当前图谱页只拉取一份图数据
- 所有“统计”都只是前端对当前已加载可见节点的局部统计
- 没有任何专门的项目级图库洞察查询

## 3. 当前实现机制

### 3.1 功能行为

- 页面支持：
  - 节点搜索
  - 包过滤
  - 展开深度
  - 节点详情
  - 视图重置

### 3.2 关键逻辑

- 后端只返回裁剪后的图节点与边
- 前端基于当前载入的图做局部交互
- 没有“热点排行”或“预览分析”层

### 3.3 已有保护/约束

- Graph API 已做项目权限校验
- 图查询已有短时缓存

## 4. 已知问题

- 图谱页缺少引导式数据摘要
- 大图项目里，用户不知道应从哪个包、文件、函数开始看
- 图库里真实没有 `File` 节点，导致“热点文件”不能直接按节点标签算
- 图库里当前没有 `IMPORTS` 边，导致“热点库/包”不能依赖 import 统计

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Graph API
- Neo4j Read Client
- 图谱页控制面板

### 5.2 相关接口

- 现有:
  - `GET /api/v1/projects/:id/graph`
- 待新增:
  - 图谱洞察接口

### 5.3 相关配置

- 无

### 5.4 相关表结构 / 存储结构

- PostgreSQL:
  - 仅用于项目权限与版本缓存键
- Neo4j:
  - 节点标签实际存在：
    - `Package`
    - `Function`
    - `Method`
    - `Struct`
    - `Interface`
  - 当前实际没有 `File` 节点
  - 当前主要关系类型：
    - `CALLS`
    - `CONTAINS`
    - `DEFINES`

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j 图数据完整性
- 项目最新成功分析结果

### 6.2 下游影响

- 图谱页可用性
- 代码理解与排查效率

## 7. 现状结论

- 当前方案是否满足需求: 不满足
- 主要缺口:
  - 没有图库洞察查询层
  - 页面没有洞察展示区
- 后续设计重点:
  - 用真实 schema 定义热点库 / 包 / 文件 / 函数
  - 保持图谱页现有浏览交互不受影响
