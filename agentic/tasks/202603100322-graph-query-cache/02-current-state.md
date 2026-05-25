# 02 现状分析

## 文档信息

- Task ID: `202603100322-graph-query-cache`
- 需求标题: 图查询缓存
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go) | 图查询业务逻辑 |
| [client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go) | Neo4j 图查询 |

## 2. 当前调用链

```text
GET /projects/:id/graph
  -> graph.Service.GetProjectGraph
  -> 项目权限校验
  -> neo4jClient.GetProjectGraph
```

## 3. 当前实现机制

- 每次请求都直接查询 Neo4j
- 当前没有任何图查询缓存
- 当前也没有显式缓存失效机制

## 4. 已知问题

- 热点项目图谱页重复打开时会重复打 Neo4j
- 同一项目同一 `max_nodes` 查询缺少结果复用

## 5. 上下游影响

### 5.1 上游

- Web 图谱页
- observability 页面跳转后的图谱排查

### 5.2 下游

- Neo4j 读查询压力
- 图谱页响应时延

## 6. 现状结论

最小可行路径是在 `graph.Service` 内增加进程内缓存，并把缓存键绑定到“项目最新成功任务完成时间”，从而在新分析成功后自动失效旧缓存。
