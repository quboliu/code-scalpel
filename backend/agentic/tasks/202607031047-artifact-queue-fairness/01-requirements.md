# 需求分析

## 背景

用户在 codeset 详情页看到 `Profile is generating` 长时间不结束。数据库诊断显示 code analysis 已成功，但 artifact 四轨任务被 seed/batch 任务占满 worker slot，且失败任务缺少可用时间退避，导致用户交互任务被饿死或持续排队。

## 目标

- 让 artifact job 具备基础公平调度能力，用户交互触发的任务不能被 seed/batch 任务长期阻塞。
- 失败重试不能立即热循环，必须按 `available_at` 退避后再进入可领取池。
- Profile 状态 API 必须如实区分 queued/running/failed/ready/missing，前端不能把所有未完成状态都展示为 generating。
- 本轮保留现有 Go + Postgres + worker 架构，不引入 Temporal，不做 River/asynq 迁移。

## 非目标

- 不重写整个任务系统。
- 不新增完整 workflow engine。
- 不改变代码分析 worker、Neo4j 写入器、object storage 结构。
- 不做管理后台完整 UI。

## 验收

- batch lane 有大量早到任务时，interactive lane 的 artifact job 仍会优先被 claim。
- 失败 job 在 retry 前会写入未来的 `available_at`，在时间到达前不会被 claim。
- profile artifact pending 时 API 返回 `queued`，running 时返回 `generating`，failed 时返回 `failed` 且带错误。
- 现有 artifact 单测通过，并新增覆盖公平调度和退避。

