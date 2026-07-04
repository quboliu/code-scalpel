# 现状分析

## 关键路径

- 产物编排：`pkg/artifact/orchestrator.go`
- 产物领取与执行：`pkg/artifact/processor.go`
- job 模型：`internal/models/job.go`
- artifact run 模型：`internal/models/artifact_run.go`
- profile status API：`pkg/api/space/service.go`、`pkg/api/space/handler.go`
- 前端 profile 展示：`code-scalpel/src/app/(dashboard)/codesets/[id]/page.tsx`

## 已知问题

1. `claimNextJob` 只按 `priority, created_at` 领取 pending artifact job，没有 `available_at`，失败后会立即回到 pending 池。
2. artifact job 没有 lane/queue 字段，seed/batch 与用户手动触发任务共享同一 FIFO 池。
3. stale recovery 也会把任务直接置回 pending，没有退避。
4. `profileGroupFromArtifactRun` 把 `pending` 和 `running` 都映射成 `generating`，前端无法区分“排队”和“执行中”。
5. API 已有 `SpaceProfileStatusQueued` 枚举，但当前没有被 artifact profile 路径使用。

## 影响范围

- 数据库：`jobs` 表新增列，依赖 GORM AutoMigrate 增量迁移。
- Worker：artifact processor 的 claim、retry、recovery、heartbeat 相关逻辑。
- API：profile status 的状态映射和响应字段。
- 前端：codeset detail 的 profile empty state 文案和 polling 条件。

