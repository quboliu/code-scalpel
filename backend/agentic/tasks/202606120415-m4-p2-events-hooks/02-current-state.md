# 现状分析：M4 P2 事件总线、脚本资产与 Hook

## 当前实现位置

- `internal/models/job.go` 定义统一 `jobs` 表模型，已有 `artifact.*` job type，generation worker 内的 artifact processor 直接从 `jobs` 认领对应 job。
- `pkg/queue/postgres_queue.go` 已有分析 worker 使用的 `SKIP LOCKED` 队列和 `pg_notify` 工具函数。
- `pkg/artifact/processor.go` 在 artifact run 成功、跳过、失败时写终态，但尚无事件发布。
- `pkg/worker/incremental_executor.go` 在分析 run 成功后更新 project latest successful run，但尚无事件发布。
- `pkg/routine/dispatcher.go` 统一回写 `routine_runs` 终态，但尚无事件发布。
- `pkg/assets/publish_pointer.go` 是版本化资产发布的公共接缝，最小发布事件可从这里注入。
- `pkg/assets/scope.go` 提供 owner/public/visible scope 规则，可复用于 scripts/hooks API。
- `cmd/server/main.go` 集中 AutoMigrate 与路由注册；`cmd/worker/main.go` 启动普通分析 worker 和 generation worker。

## 关键路径

1. API / worker 写入 `jobs`。
2. 分析 worker 按 language 认领 `code_analysis` job。
3. generation worker 启动 artifact processor，认领 `artifact.*` job。
4. routine scheduler/dispatcher 直接创建并更新 `routine_runs`。
5. 资产 publish 通过各领域服务调用 `assets.PublishPointer`。

## 已知问题

- 事件总线、scripts、hooks 表和 API 尚不存在。
- 现有 job 队列按 language 查询，`hook.execute` 不适合接入普通分析 worker，需要 generation worker 专用 processor。
- `PublishPointer` 当前不知道资产类型，作为公共接缝只能发布通用 payload，类型化精细信息留给后续各发布服务补充。
- `routine_runs` 的 `trigger` 目前只有 `scheduled/manual`，notify 动作如复用该表需用最小兼容值并在摘要中标注来源。

## 上下游影响

- 上游事件发布点只做追加发布，不改变事务原行为。
- 下游 Hook 分发通过 jobs 异步执行，单 hook 失败不会阻断事件消费批次。
- REST API 仅 owner scope 读写，避免新增 IDOR 面。
