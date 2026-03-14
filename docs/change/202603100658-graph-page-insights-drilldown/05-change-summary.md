# 05 修改说明

## 文档信息

- Task ID: `202603100658-graph-page-insights-drilldown`
- 需求标题: 图谱洞察支持点击钻取并补充跨包调用/核心入口/循环依赖分析
- 日期: 2026-03-10
- 负责人: Codex

## 1. 修改目标

- 把图谱页洞察从静态榜单升级为可点击分析面板
- 增加三类项目级洞察:
  - 跨包调用
  - 核心入口函数
  - 循环依赖包
- 为洞察项增加入度/出度 drilldown

## 2. 主要改动

### 2.1 后端接口

- 扩展 `GET /api/v1/projects/:id/graph/insights`
- 新增 `GET /api/v1/projects/:id/graph/insights/drilldown`

### 2.2 数据结构

- 新增:
  - `GraphCallPairItem`
  - `GraphCycleItem`
  - `GraphInsightDrilldownResponse`
  - `GraphDrilldownLink`

### 2.3 Neo4j 查询

- 新增洞察:
  - `crossPackageCalls`
  - `entryFunctions`
- 循环依赖不再单独走全量重查询
  - 改为基于跨包调用 top candidate 在服务层派生
- package / library / package-pair drilldown 改为基于实体 `qualified_name` 推导包名
  - 避免 `Package-[:CONTAINS]->Entity` 的大范围 join

### 2.4 前端图谱页

- 图谱页新增三组洞察榜单
- 所有洞察项支持点击
- 右侧详情面板支持两种模式:
  - 节点详情
  - 洞察 drilldown 详情
- drilldown 中展示:
  - outgoing view
  - incoming view

## 3. 变更文件

- 后端:
  - `pkg/api/graph/dto.go`
  - `pkg/api/graph/service.go`
  - `pkg/api/graph/handler.go`
  - `pkg/graph/neo4j/client.go`
- 前端:
  - `web/app/src/lib/api.ts`
  - `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx`
  - `web/app/src/app/(dashboard)/projects/[id]/graph/graph.module.css`
  - `web/app/src/lib/i18n.tsx`

## 4. 兼容性说明

- 原有 `/graph` 和 `/graph/insights` 使用方式仍兼容
- 新增字段属于向后兼容扩展
- 新增 drilldown 接口不影响旧调用方

## 5. 风险说明

- 冷启动大项目下 `graph/insights` 首次请求仍偏慢
- 当前“循环依赖包”是预览型候选派生，不是全量精确枚举
- 对页面导览用途足够，但不适合作为严格离线审计结果
