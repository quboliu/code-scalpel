# 02 现状分析

## 文档信息

- Task ID: `202603100658-graph-page-insights-drilldown`
- 需求标题: 图谱洞察支持点击钻取并补充跨包调用/核心入口/循环依赖分析
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口:
  - [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/handler.go)
- 关键服务:
  - [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go)
- Neo4j 查询:
  - [client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go)
- 页面:
  - [page.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx)

### 1.2 当前能力

- 已有：
  - 热点库
  - 热点包
  - 热点文件
  - 热点函数
- 现状缺失：
  - 点击钻取
  - 出度/入度视图
  - 跨包调用
  - 核心入口函数
  - 循环依赖包

## 2. 当前数据流 / 调用链

```text
图谱页
  -> GET /projects/:id/graph
  -> GET /projects/:id/graph/insights
  -> 渲染静态榜单
```

## 3. 当前实现机制

- 洞察是项目级静态榜单
- 热点函数点击时仅尝试在当前裁剪图内聚焦
- 没有单独的 drilldown 查询与状态管理

## 4. 已知问题

- 榜单不能继续解释“为什么热”
- 新增的结构性分析项还未实现
- 函数聚焦只依赖当前裁剪图，不适合包/库/文件类洞察

## 5. 与本次需求相关的内容

### 5.1 相关模块

- graph dto / service / handler
- neo4j read client
- graph page

### 5.2 相关接口

- 现有：
  - `GET /projects/:id/graph`
  - `GET /projects/:id/graph/insights`
- 待新增：
  - `GET /projects/:id/graph/insights/drilldown`

### 5.3 相关数据结构

- 当前 `GraphInsightsResponse` 只覆盖 4 类热点榜单
- 当前无 drilldown DTO

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j CALLS/CONTAINS/DEFINES 关系
- 图谱页当前洞察状态

### 6.2 下游影响

- 图谱页交互体验
- 项目排查和导览效率

## 7. 现状结论

- 当前方案是否满足需求: 不满足
- 主要缺口:
  - 缺少 drilldown API
  - 缺少高级结构洞察
- 后续设计重点:
  - 用统一 drilldown 模型承载所有洞察点击行为
