# 05 修改说明

## 文档信息

- Task ID: `202603100322-graph-query-cache`
- 需求标题: 图查询缓存
- 日期: 2026-03-10

## 1. 改了什么

- 为 `graph.Service` 增加了进程内图查询缓存
- 缓存 key 绑定：
  - `project_id`
  - `max_nodes`
  - `latest_success_job_completed_at`
- 新增 graph cache hit/miss metrics

## 2. 为什么这么改

- 当前图查询每次都会直接读 Neo4j，热点项目重复打开图谱页时成本偏高
- worker 和 server 是不同进程，不能依赖内存回调失效
- 把缓存键绑定到“最近成功任务完成时间”，可以在新分析成功后自动失效旧缓存

## 3. 改动文件清单

- [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/graph/service.go)
- [metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go)
- [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-graph-query-cache/04-verification.md)
- [05-change-summary.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-graph-query-cache/05-change-summary.md)
- [06-closure.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-graph-query-cache/06-closure.md)

## 4. 配置 / 接口 / 数据变更

- 配置变更：无
- 接口变更：无业务 API 变更
- 数据库变更：无
- 新增 metrics：
  - `codescalpel_graph_cache_requests_total{result}`

## 5. 风险与回滚

- 风险：
  - 当前缓存只在单 API 实例内生效
  - 每次查询仍需要一次轻量 DB 查询来获取版本键
- 回滚方式：
  1. 回退 `graph.Service` 缓存逻辑
  2. 回退 graph cache metrics
  3. 重建并重启 `server`

## 6. 已知限制

- 当前没有跨实例共享缓存
- 当前 TTL 为代码内固定短时值
- 当前没有把 graph cache 命中率展示到 observability 页面
