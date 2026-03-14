# 需求分析

## 需求背景

1. 图谱可视化只显示一种节点类型（全部是 Function），因为 Cypher 查询按默认顺序返回前 N 个节点，而 Function 数量最多（31000+）占据了所有配额
2. 图谱只显示函数调用关系（CALLS），缺少 CONTAINS（包含）和 DEFINES（定义）等更丰富的结构关系
3. 用户期望看到：包→类/函数的包含关系、类→方法的定义关系、接口实现关系等多层次结构图谱
4. 前一次修复已让后端正确返回节点类型，但节点颜色仍然只有一种，因为取样不够多样化

## 目标

- 改进节点取样策略，确保各类型节点（Package、Struct、Interface、Function、Method）都有代表
- 在图谱可视化中显示多种关系类型（CALLS、CONTAINS、DEFINES），并用不同颜色/样式区分
- 修复 G6 节点颜色渲染问题，确保 per-node fill 生效
- 前端展示更丰富的结构化图谱

## 非目标

- 不修改 Neo4j 存储结构
- 不新增 API 端点（在现有端点内改进）

## 影响范围

- `pkg/graph/neo4j/client.go` — 改进节点取样 Cypher 查询
- `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` — 边样式区分、颜色修复

## 验收标准

1. 默认视图中至少包含 3 种以上节点类型
2. 图谱中同时显示 CALLS、CONTAINS、DEFINES 三种关系，用不同颜色区分
3. 节点颜色与图例一致（Function 为绿色等）
4. 节点详情面板正确显示具体类型
