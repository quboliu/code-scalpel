# 02 现状分析

## 文档信息

- Task ID: `202603100658-system-scalability-ha-performance-assessment`
- 需求标题: 全项目高并发高可用高性能可优化点分析
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- API 入口: `cmd/server/main.go`
- Worker 入口: `cmd/worker/main.go`
- 路由装配: `pkg/api/router.go`
- 任务队列: `pkg/queue/postgres_queue.go`
- Worker 调度: `pkg/worker/worker.go`
- 图存储: `pkg/graph/neo4j`
- 文件浏览: `pkg/api/files/service.go`
- 图查询: `pkg/api/graph/service.go`
- 部署: `deployments/docker-compose.yml`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `README.md` | 系统概览与本地部署说明 | 否 |
| `pkg/queue/postgres_queue.go` | 基于 Postgres 的任务队列 | 否 |
| `pkg/worker/worker.go` | worker 池与任务执行主链路 | 否 |
| `pkg/api/graph/service.go` | 图查询、洞察与 snapshot 逻辑 | 否 |
| `pkg/api/files/service.go` | 文件树与文件内容缓存 | 否 |
| `deployments/docker-compose.yml` | 当前部署形态 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户上传 ZIP
  -> API 生成 presigned URL
  -> 客户端直传对象存储
  -> API 确认上传完成
  -> API 创建分析任务
  -> Worker 从 PostgreSQL 队列拉任务
  -> Worker 下载 ZIP / 分析 / 写入 Neo4j
  -> Graph API / Files API / Observability API 提供查询
```

### 2.2 关键调用说明

- 任务消费基于 `SELECT ... FOR UPDATE SKIP LOCKED`
- worker 按语言运行，内部 worker 池自动扩缩容
- 图写入目前是项目级“清空再全量重建”
- 文件和图查询已有进程内缓存
- 洞察 snapshot 已支持数据库持久化与成功后预构建

## 3. 当前实现机制

### 3.1 已完成的关键增强

- 任务创建去重与项目级并发限制
- worker 池自动扩缩容
- 图写入全局限并发
- 文件树 / 文件内容缓存
- 图查询缓存
- 登录 / observability 接口限流
- 图谱页洞察、下钻、冷请求优化、成功后预构建

### 3.2 当前系统优点

- 读写主链路清晰
- 上传走直传对象存储，避免压 API
- worker 与语言运行时已拆开
- 图写入、任务处理、图查询都有初步的并发保护
- 已具备基本 observability

### 3.3 当前实现边界

- 仍以单套 PostgreSQL、单套 Neo4j、单套 MinIO、本地 compose 为主
- 缓存、限流、配额大多是单进程级
- 队列、图写入、图查询尚未引入更完整的分布式协调层

## 4. 已知问题

- 多数可靠性能力仍未达到生产级 HA
- 扩缩容仍主要发生在单容器内部，而不是跨实例 / 跨节点
- 大仓库分析与图写入仍然偏重
- 多个核心状态仍保存在同一个主数据库里，没有更强的隔离与容灾

## 5. 与本次需求相关的内容

### 5.1 相关模块

- API Server
- Worker
- PostgreSQL 队列与业务表
- Neo4j 图写入与图查询
- S3/MinIO 文件存储
- Frontend 页面查询
- Observability

### 5.2 相关接口

- `/api/v1/projects/:id/analyze`
- `/api/v1/projects/:id/graph`
- `/api/v1/projects/:id/graph/insights`
- `/api/v1/projects/:id/files/tree`
- `/api/v1/projects/:id/files/content`
- `/api/v1/observability/overview`

### 5.3 相关配置

- worker pool 配置
- graph insight 缓存 / 预构建配置
- graph write 并发配置

### 5.4 相关表结构 / 存储结构

- `jobs`
- `projects`
- `graph_insight_snapshots`
- Neo4j 项目图
- 对象存储 ZIP 文件

## 6. 上下游影响

### 6.1 上游依赖

- 用户上传与触发分析
- 对象存储可用性
- PostgreSQL / Neo4j 可用性

### 6.2 下游影响

- 图谱页首开时延
- worker 吞吐
- 图查询稳定性
- 运维排障效率

## 7. 现状结论

- 当前方案是否满足需求: 已具备基础并发与性能治理能力，但还未达到完整高可用、高并发架构形态
- 主要缺口:
  - 分布式缓存与限流
  - 数据层高可用
  - 队列与调度深化
  - 图数据库演进
  - 部署与容灾体系
- 后续设计重点: 按收益与风险分层给出系统级优化路线
