# 05 交付总结

- **task-id**：202607052214-per-project-graph-write-lock
- **闭环状态**：已闭环。锁协议 Claude 定死设计、逐行 review；实现/测试 codex；**真实 PG + -race 并发 4 用例组长亲验全绿**；主栈全 worker 重建部署。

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
- **组长补跑真实 PG（一次性 pgvector + CS_TEST_STACK 护栏 + DSN）**：`go test -tags=integration -race` 4 用例全绿——同项目串行（maxSlots=2 隔离，证串行来自 per-project 锁）/跨项目并行/全局上限/无残留锁。详见 04。

## 风险与回滚

- 并发语义按 03 定稿实现，未调整加锁顺序、try-vs-blocking 选择或 project-miss 释放回退语义。
- 回滚可把 `GRAPH_WRITE_MAX_CONCURRENCY=1` 恢复为全局串行；代码层可 revert 本任务改动，无 schema / 数据迁移。

## 交付说明

**部署终态（2026-07-06）**：合入 feat/studio-nodes（a7209a5），全部 worker（go/polyglot/generation + java-soot/joern×4/ts）重建到新代码 + GRAPH_WRITE_MAX_CONCURRENCY=4；go worker listener 已连、无锁错误。

**为何必须全 worker 重建**：compose env 已改 =4，若语言 worker 停在旧代码却被 =4 重建会不安全（旧代码无 per-project 锁 + 4 并发槽 → legacy 路径同项目并发写风险）；新代码的 per-project 锁使 =4 安全。同一 project 只由其语言对应的单一 worker 写入，跨语言 worker 不会写同一 project。
