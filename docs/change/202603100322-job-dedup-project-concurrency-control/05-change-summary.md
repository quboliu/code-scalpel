# 05 修改说明

## 文档信息

- Task ID: `202603100322-job-dedup-project-concurrency-control`
- 需求标题: 任务去重与项目级并发限制
- 日期: 2026-03-10

## 1. 改了什么

- 在 `job.Service.Create` 中增加“同项目同语言活跃任务”检查
- 新增 `ActiveJobConflictError` 用于返回已存在的活跃任务
- 在 `job.Handler.Create` 中将该错误映射为 HTTP `409 Conflict`
- 新增 `ActiveJobConflictResponse`，冲突时返回已有任务详情

## 2. 为什么这么改

- 当前最高优先级并发问题是重复创建分析任务
- 该改动可以在不调整队列、不改表结构的前提下，先提供第一层背压
- 返回已有任务详情后，前端和 CLI 可以更容易给出明确提示

## 3. 改动文件清单

- [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/job/service.go)
- [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/job/handler.go)
- [dto.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/job/dto.go)
- [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-job-dedup-project-concurrency-control/04-verification.md)
- [05-change-summary.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-job-dedup-project-concurrency-control/05-change-summary.md)
- [06-closure.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-job-dedup-project-concurrency-control/06-closure.md)

## 4. 配置 / 接口 / 数据变更

- 配置变更：无
- 数据库变更：无
- 接口行为变更：`POST /api/v1/projects/:id/analyze` 在同项目同语言存在 `pending/processing` 任务时返回 `409`
- 返回体变更：新增冲突返回结构，包含 `existing_job`

## 5. 风险与回滚

- 风险：该方案是服务层检查，不是数据库强约束，极端并发下仍存在双写窗口
- 回滚方式：
  1. 回退 `pkg/api/job/service.go` 中的活跃任务检查
  2. 回退 `pkg/api/job/handler.go` 中的 `409` 处理
  3. 重新部署 `server`

## 6. 已知限制

- 当前并发限制只覆盖“同项目同语言”
- 不限制不同语言同时分析同一项目
- 不限制同一用户跨项目并发任务数
- 仍未引入数据库唯一约束或排他约束
