# 04 验证记录

- **task-id**：202607052214-per-project-graph-write-lock
- **验证时间**：2026-07-06
- **验证范围**：两级图写锁实现、配置注入、worker 调用点、主 compose 显式并发配置、integration 测试编译与 fail-closed 护栏。

## 静态与编译验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 全仓编译 | `GOCACHE=/tmp/codex-gocache go build ./...` | 首次失败：`graph_write_limiter.go` 项目锁 try 出错路径少接 `unlockAdvisoryLock` 返回值；修正后重跑通过 |
| 目标包 vet | `GOCACHE=/tmp/codex-gocache go vet ./pkg/coordination ./pkg/worker ./cmd/worker` | 通过 |
| coordination 非集成测试 | `GOCACHE=/tmp/codex-gocache go test ./pkg/coordination` | 通过（无非集成测试文件） |

## Integration 测试护栏

新增 `pkg/coordination/graph_write_limiter_test.go`，带 `//go:build integration`，并在测试入口要求：

- `CS_TEST_STACK=1`
- `CS_GRAPH_WRITE_LIMITER_DSN` 非空

本轮按用户要求不启动 Docker、不触碰运行中服务，因此未连接真实 PG。为了确认测试文件能被 integration tag 编译并且不会误连默认库，执行：

```bash
GOCACHE=/tmp/codex-gocache go test -tags=integration ./pkg/coordination -run TestGraphWriteLimiter -count=1
```

结果：**按预期失败**，四个用例均在 `CS_TEST_STACK=1 required (fail-closed: refuse to run against non-test DB)` 处拒跑。该结果只证明护栏生效和测试代码参与编译；真实 PG 并发行为需在一次性隔离栈中补跑：

```bash
CS_TEST_STACK=1 \
CS_GRAPH_WRITE_LIMITER_DSN='<test postgres dsn>' \
GOCACHE=/tmp/codex-gocache \
go test -tags=integration ./pkg/coordination -run TestGraphWriteLimiter -count=1
```

## 协议核对

- `Acquire(ctx, projectID)`：先循环 try 全局 slot；全局满则关闭连接并按 pollInterval / ctx 回退。
- 已持 slot 后 try per-project；project 未拿到时释放已持 slot、关闭连接、按 pollInterval / ctx 回退。
- 成功时 permit 同时持有全局 slot 与 project 锁。
- `Release`：先 unlock project，再 unlock slot，两个 unlock 均检查返回值，最后关闭连接。
- project key 派生为 `int32(fnv32a(projectID[:]))`，使用 `hash/fnv.New32a()`。

## 未执行项

- 未启动 Docker / test-stack。
- 未连接真实 Postgres 执行四个 integration 并发场景；原因是本轮环境不提供真实 PG，且用户明确要求不碰 Docker / 运行中服务。

## 组长决定性验证（真实 PG + -race，2026-07-05）

codex 沙箱无 PG 跑不了集成测试；组长用一次性 pgvector 容器（CS_TEST_STACK=1 护栏 + CS_GRAPH_WRITE_LIMITER_DSN）跑全部 4 用例，`-race` 全绿：

- **SerializesSameProject**（**maxSlots=2** 特意让全局容量不成约束）：同 projectID 第二个 acquire 在第一个持有期间 `assertNotAcquired`（150ms 内拿不到）→ 释放后拿到。**证明串行来自 per-project 锁而非 slot**——精准隔离正确性与容量两关注点；
- **AllowsDifferentProjectsInParallel**：不同 projectID（maxSlots=2）两个都立即拿到 → 跨项目并行；
- **HonorsGlobalCapacity**：maxSlots 满时第 N+1 阻塞 → 全局上限护 Neo4j 生效；
- **ReleaseLeavesNoResidualLocks**：`assertNoGraphWriteLimiterLocks` 查 PG 无残留 advisory lock → 释放干净。

## 组长逐行 review（并发红线）

锁协议实现与 03-design『锁协议定稿』**逐行一致**：全 try-lock（无阻塞持有）、project 抢不到即释放已持 slot 回退（无浪费无死锁）、Release 先 project 后 slot 的 LIFO、两 unlock 均检查返回值（errors.Join）。命名空间 42043 与全局 42042/layout/incremental 单参锁不撞。codex 未改任何并发语义。
