# 02 现状分析

## 文档信息

- Task ID: `202603100658-graph-insights-cold-start-optimization`
- 需求标题: 图谱洞察冷请求多级性能优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

- Graph service:
  - [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go)
- Neo4j 读查询:
  - [client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go)

## 2. 当前数据流 / 调用链

```text
graph page
  -> GET /projects/:id/graph/insights
    -> graph.Service.GetProjectInsights
      -> buildProjectVersion
      -> in-memory insightsCache
      -> neo4j.Client.GetProjectInsights
        -> summary query
        -> hot libraries
        -> hot packages
        -> hot files
        -> hot functions
        -> cross package calls
        -> entry functions
        -> cyclic package derivation
```

## 3. 当前实现机制

- 当前只有进程内短缓存
  - key 绑定 `project_id + latest_success_job_completed_at`
  - TTL 为 2 分钟
- 缓存只对“已经算过一次”的 server 进程生效
- server 重启后缓存全部丢失
- 冷请求仍然直接打全套 Neo4j 聚合查询

## 4. 当前性能现象

- 真实大项目 `48ebcc0e-5ed7-4346-8799-9ce38b210072`
- `graph/insights` 冷请求实测约 `16s+`
- drilldown 相对可接受：
  - function 大约 `0.35s`
  - cross package 大约 `1.6s`
  - cycle 大约 `1.8s`

## 5. 已知瓶颈

- `GetProjectInsights` 把多类洞察串行执行
- 热点函数 / 核心入口函数都属于全项目函数级聚合
- 当前没有跨查询的中间结果复用
  - 例如函数调用统计会被不同榜单重复计算
- 当前没有冷启动预热
- 当前没有持久化快照

## 6. 已确认现状

- 循环依赖已从独立重查询降级为基于跨包调用候选派生
- 当前最重的慢点已不再是 cycle，而更偏向热点函数类聚合
- 前端已完成兼容，不需要为这次优化改协议

## 7. 现状结论

- 当前方案是否满足性能诉求: 不满足
- 主要缺口:
  - 冷请求仍走全量实时聚合
  - 中间结果未复用
  - 重启后没有预热
