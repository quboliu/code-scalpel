# 02 现状分析

## 文档信息

- Task ID: `202603100322-high-concurrency-scenarios-assessment`
- 需求标题: 项目高并发场景与应对方案分析
- 日期: 2026-03-10

## 1. 当前实现位置

### 1.1 关键代码位置

| 文件 | 作用 |
| --- | --- |
| [pkg/api/router.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/router.go) | API 路由与中间件入口 |
| [pkg/api/upload/service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/upload/service.go) | 上传 URL 生成与上传确认 |
| [pkg/api/job/service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/job/service.go) | 任务创建与任务查询 |
| [pkg/queue/postgres_queue.go](/home/quboliu/WorkSpace/code-scalpel/pkg/queue/postgres_queue.go) | PostgreSQL 队列实现 |
| [pkg/worker/worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go) | Worker 执行主循环 |
| [pkg/storage/s3/client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/storage/s3/client.go) | S3/MinIO 访问 |
| [pkg/api/files/service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/files/service.go) | 文件树/文件内容读取 |
| [pkg/graph/neo4j/client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/client.go) | Neo4j 查询入口 |
| [pkg/graph/neo4j/writer.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/writer.go) | Neo4j 全量写入 |
| [internal/database/postgres.go](/home/quboliu/WorkSpace/code-scalpel/internal/database/postgres.go) | PostgreSQL 连接池配置 |

## 2. 当前主链路

```text
用户请求 API
  -> PostgreSQL 校验项目/创建任务
  -> 前端直传 ZIP 到 S3/MinIO
  -> Worker 从 PostgreSQL 队列抢任务
  -> Worker 下载 ZIP 并解压
  -> Worker 做语言分析
  -> Worker 全量写入 Neo4j
  -> 前端查询项目、任务、图、文件
```

## 3. 当前已具备的并发友好能力

### 3.1 任务队列使用 `FOR UPDATE SKIP LOCKED`

当前队列出队使用 PostgreSQL 的 `SELECT ... FOR UPDATE SKIP LOCKED`，这是目前最关键的并发保护。

作用：

- 多个 Worker 并发拉任务时不会重复消费同一个任务
- 避免传统“先查再改”导致的抢占冲突

### 3.2 Worker 有心跳和僵尸任务恢复

当前 Worker 具有：

- 心跳更新 `locked_at`
- 定时恢复 stale job
- 最大重试次数控制

这使得高并发下的“长任务”和“Worker 异常退出”至少不会永久卡死任务。

### 3.3 上传数据面已走对象存储直传

上传采用：

- API 只负责生成 presigned URL
- 文件本体由客户端直接 PUT 到 S3/MinIO

这避免了大文件流量直接压垮 API Server。

### 3.4 PostgreSQL 基础连接池已配置

当前数据库连接池配置为：

- `MaxIdleConns = 10`
- `MaxOpenConns = 100`
- `ConnMaxLifetime = 1h`

这是基础级别的并发保护，至少避免“每请求临时建连接”。

### 3.5 Worker 已按语言拆分运行时

当前部署里有：

- Go Worker
- Java Worker
- Rust Worker

这意味着不同语言任务天然做了运行时隔离，能减少跨语言资源争抢。

## 4. 当前高并发薄弱点

### 4.1 任务创建无背压

当前任务创建逻辑是直接插入 `jobs` 表，没有：

- 项目级并发限制
- 用户级并发限制
- 全局队列水位限制
- 重复任务去重

结果：

- 大量用户同时点“Run Analysis”时，队列会快速膨胀

### 4.2 文件浏览会反复下载并解压 ZIP

当前文件树和文件内容读取逻辑每次都：

- 检查对象存在
- 下载 ZIP 到临时目录
- 本地打开 ZIP
- 读取树或文件内容

结果：

- 用户频繁点文件浏览页时，会重复下载同一个 ZIP
- 并发查看同一项目文件，会形成 S3 带宽和本地 IO 放大

### 4.3 图写入是“全量清空 + 全量重建”

当前写图逻辑是：

1. 按项目 `DETACH DELETE`
2. 全量写节点
3. 全量写边

结果：

- 大图任务并发时 Neo4j 写入压力会很高
- 同一项目多次分析会造成图库抖动
- 无法局部更新，导致写放大

### 4.4 图查询缺少更细粒度分页/缓存

当前项目图查询会：

- 按 `project_id` 取一批节点
- 再取这些节点之间的边

结果：

- 多用户同时打开图谱页时，Neo4j 热点查询会集中在同一项目
- 缺少缓存层和查询结果复用

### 4.5 Worker 是单任务串行处理模型

从当前 `worker.Run` 看，每个 Worker 进程本质上是单任务循环处理。

结果：

- 单个 Worker 实例吞吐有限
- 高并发时只能靠多副本扩容
- 大任务会长期占住一个 Worker

### 4.6 API 层没有限流/配额/熔断

当前 Gin 层有日志、metrics、CORS，但没有：

- 用户级限流
- IP 限流
- 热点接口保护
- 降级/熔断

结果：

- `/auth/login`、`/projects`、`/observability/overview` 等接口在高频调用下容易压 PostgreSQL

## 5. 可能受影响的上下游

### 5.1 上游

- 前端轮询策略
- CLI 批量调用
- 第三方脚本批量触发任务

### 5.2 下游

- PostgreSQL 锁竞争和连接池
- S3/MinIO 带宽
- Neo4j 写事务与查询事务
- Worker 宿主机 CPU / 内存 / IO

## 6. 现状结论

当前系统对“中等并发”已经有一定基础能力，最关键的是：

- 队列出队并发安全
- 上传走对象存储直传
- Worker 有心跳和恢复机制

但对真正的高并发场景，仍然明显缺少：

- 背压
- 限流
- 缓存
- 查询隔离
- 图写入增量化
- 文件浏览缓存
