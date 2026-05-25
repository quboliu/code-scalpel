# 02 现状分析

## 文档信息

- Task ID: `202603100322-job-dedup-project-concurrency-control`
- 需求标题: 任务去重与项目级并发限制
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [pkg/api/job/handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/job/handler.go) | 分析任务创建 HTTP 入口 |
| [pkg/api/job/service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/job/service.go) | 任务创建逻辑 |
| [internal/models/job.go](/home/quboliu/WorkSpace/code-scalpel/internal/models/job.go) | Job 状态定义 |

## 2. 当前调用链

```text
POST /api/v1/projects/:id/analyze
  -> job.Handler.Create
  -> job.Service.Create
  -> 校验 project
  -> 直接插入 jobs(status=pending, language=...)
```

## 3. 当前实现机制

当前 `job.Service.Create` 只做两件事：

1. 校验项目存在且当前用户是 owner
2. 直接插入一个新的 `pending` 任务

当前没有：

- 同项目活跃任务检查
- 同语言重复任务检查
- 项目级并发上限
- 409 冲突返回

## 4. 已知问题

- 同一项目可连续创建多个相同语言任务
- 同一项目在 `pending/processing` 状态下仍可继续排队
- 高并发点击“Run Analysis”会造成重复排队

## 5. 相关状态定义

当前 Job 状态：

- `pending`
- `processing`
- `success`
- `failed`
- `timeout`

其中对“活跃任务”的合理判定应为：

- `pending`
- `processing`

## 6. 上下游影响

### 6.1 上游

- Web 项目详情页的“Run Analysis”
- CLI `projects analyze`

### 6.2 下游

- PostgreSQL 任务表
- Worker 出队吞吐
- Neo4j 写图频率

## 7. 现状结论

当前系统在任务创建阶段完全没有背压。最小改动路径是在 `job.Service.Create` 中增加“同项目同语言活跃任务”检查，并在 handler 中返回 409。
