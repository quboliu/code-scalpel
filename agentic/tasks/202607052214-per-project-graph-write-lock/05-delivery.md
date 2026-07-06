# 05 交付总结

- **task-id**：202607052214-per-project-graph-write-lock
- **闭环状态**：代码实现与非集成验证已闭环；真实 PG integration 并发验证已落测试但本轮未实跑。

## 变更说明

按 `03-design.md`「锁协议定稿」实现两级锁：

- `pkg/coordination/graph_write_limiter.go`：`Acquire(ctx, projectID uuid.UUID)` 先 try 全局 slot，再 try per-project；project 忙时释放 slot 后回退轮询；permit 记录 `projectKey`；`Release` 先释放 project 锁，再释放 slot 锁，并检查两个 unlock 返回值。
- `internal/config/config.go`：`GRAPH_WRITE_MAX_CONCURRENCY` 默认值从 `1` 改为 `4`；新增 `GRAPH_WRITE_PROJECT_LOCK_NAMESPACE=42043`。
- `cmd/worker/main.go`：构造 `GraphWriteLimiter` 时传入 project namespace。
- `pkg/worker/worker.go` 与 `pkg/worker/incremental_executor.go`：两处 `Acquire` 均传 `job.ProjectID`。
- `deployments/docker-compose.yml`：所有 worker 服务保留 `GRAPH_WRITE_MAX_CONCURRENCY` 显式 env 行，值从 `1` 改为 `4`。
- `pkg/coordination/graph_write_limiter_test.go`：新增真实 PG integration 测试，覆盖同 project 串行、不同 project 并行、`maxSlots=1` 全局上限、Release 后无残留。

## 验证结论

- `GOCACHE=/tmp/codex-gocache go build ./...`：通过。
- `GOCACHE=/tmp/codex-gocache go vet ./pkg/coordination ./pkg/worker ./cmd/worker`：通过。
- `GOCACHE=/tmp/codex-gocache go test ./pkg/coordination`：通过（无非集成测试文件）。
- `GOCACHE=/tmp/codex-gocache go test -tags=integration ./pkg/coordination -run TestGraphWriteLimiter -count=1`：按预期被 `CS_TEST_STACK=1` 护栏拒跑；未连接真实 PG。

## 风险与回滚

- 并发语义按 03 定稿实现，未调整加锁顺序、try-vs-blocking 选择或 project-miss 释放回退语义。
- 回滚可把 `GRAPH_WRITE_MAX_CONCURRENCY=1` 恢复为全局串行；代码层可 revert 本任务改动，无 schema / 数据迁移。

## 交付说明

本轮未 commit、未 push、未启动 Docker、未触碰运行中服务。真实 PG integration 验证需在隔离栈可用时用 `CS_TEST_STACK=1` 和 `CS_GRAPH_WRITE_LIMITER_DSN` 补跑。
