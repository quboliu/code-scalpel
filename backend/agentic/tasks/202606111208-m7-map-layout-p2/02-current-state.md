# 02 现状分析

## 文档信息

- Task ID: 202606111208-m7-map-layout-p2
- 需求标题: M7 地图级确定性布局 P2
- 日期: 2026-06-11
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- API 入口: `pkg/api/graph/handler.go`, `pkg/api/graph/service.go`, `pkg/api/graph/dto.go`
- Neo4j 图查询: `pkg/graph/neo4j/client.go`, `pkg/graph/neo4j/layout.go`
- 布局库: `pkg/graph/layout/types.go`, `pkg/graph/layout/louvain.go`
- Worker 接缝: `pkg/worker/worker.go`, `pkg/worker/incremental_executor.go`
- V2 前端: `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/graph/dto.go` | graph API 响应 DTO | 是 |
| `pkg/api/graph/service.go` | 版本计算、访问校验、Graph 响应组装 | 是 |
| `pkg/api/graph/handler.go` | graph 路由与 HTTP handler | 是 |
| `pkg/graph/neo4j/client.go` | 基础 graph 查询与 DTO | 是 |
| `pkg/graph/neo4j/layout.go` | P1 布局写入与派生结构 | 是 |
| `pkg/graph/layout/types.go` | 纯布局算法入口 | 是 |
| `pkg/worker/incremental_executor.go` | 指纹增量分析路径 | 是 |
| `web/app/src/lib/api.ts` | 前端 API 类型与调用 | 是 |
| `_v2/components/V2GraphView.tsx` | React Flow 渲染与布局 | 是 |
| `_v2/lib/*` | V2 类型、分组、布局适配 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
V2GraphPage
  -> api.graph.get(projectId, 800)
  -> GET /projects/:id/graph
  -> graph.Service.GetProjectGraph
  -> neo4j.Client.GetProjectGraph
  -> V2GraphView 运行 deriveGroups / deriveContainers / ELK
```

```text
Worker AnalyzeWithFingerprint
  -> writeIRIncrementalForRun
  -> neo4j.WriteIRIncremental
  -> 仅返回 added/modified/removed 计数
  -> job success 后异步 ComputeProjectLayout 全量预计算
```

## 3. 当前实现机制

- P1 后端布局会写回 `layout_x/layout_y/community_id/layout_version`，并写入 `LayoutCommunity` 与 `LAYOUT_COMMUNITY_EDGE`。
- graph API 目前直接返回 `[]neo4j.Node` 与 `[]neo4j.Edge`，响应体没有 graph/layout 版本字段。
- `neo4j.Node` 的 `Properties` 已包含节点属性，但没有顶层 layout 字段；前端也没有读取这些字段。
- V2 React Flow 当前 overview 是前端 `deriveGroups` 后用 ELK 排列 cluster；layer-detail 用 `deriveContainers` + ELK。
- V2 已有 `layoutPending` 遮罩，文案为“正在布局…”，但含义是客户端 ELK。
- `WriteIRIncremental` 当前统计只有计数，无法映射受影响社区。

## 4. 已知问题

- 前端 Louvain/ELK 仍在 V2 关键路径，不能满足地图级稳定。
- L1 社区聚合虽已持久化，但没有 API 暴露。
- 增量局部重排缺变更节点 id、受影响社区查询、锚点冻结与阈值判断。
- 现有 graph API 采样仍限制 L2/L3 数据完整度，P2 只能先把第一档链路打通。

## 5. 上下游影响

### 5.1 上游依赖

- P1 已交付的 layout 写入和派生结构。
- 最新成功 job 的 `completed_at` 作为 graph version。
- Neo4j graph write 后的变更节点集合。

### 5.2 下游影响

- V2 图谱页将优先显示稳定坐标。
- 旧 API 消费者继续看到原 `nodes/edges` 字段；新增字段向后兼容。
- Worker 成功路径会在增量写入后触发布局局部更新或全量重算。

## 6. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: API 版本与 L1 查询、前端稳定坐标消费、增量局部重排入口。
- 后续设计重点: 保持兼容、边形态纯函数、未受影响社区坐标不变。
