# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "NewGraphWriteLimiter|graphWriteLimiter\\.Acquire|GRAPH_WRITE_MAX_CONCURRENCY|GraphWriteProjectLockNamespace|GraphWriteLockNamespace|CS_TEST_STACK|GRAPH_WRITE" .` | 搜索锁构造、调用点、配置和测试护栏现状 | 成功，定位核心代码与 compose 显式并发值 |
| 2 | `rg -n "lib/pq|jackc/pgx|sql.Open\\(" go.mod go.sum pkg internal cmd tests` | 确认 integration 测试可用的 Postgres SQL driver | 成功，项目已有 `github.com/jackc/pgx/v5` |
| 3 | `rg -n "TEST_.*DSN|DATABASE_URL|CS_A1_VERIFY_DSN|TEST_DB|POSTGRES_DSN" .github scripts tests internal pkg -S` | 核对测试栈环境变量和 DSN 约定 | 成功，确认本测试使用独立 DSN env |
| 4 | `apply_patch` | 修改 graph write limiter、配置、worker 调用点、compose，并新增 integration 测试与任务文档 | 成功 |
| 5 | `gofmt -w pkg/coordination/graph_write_limiter.go pkg/coordination/graph_write_limiter_test.go internal/config/config.go cmd/worker/main.go pkg/worker/worker.go pkg/worker/incremental_executor.go` | 格式化 Go 文件 | 成功 |
| 6 | `rg -n "NewGraphWriteLimiter\\(|\\.Acquire\\(ctx\\)|GRAPH_WRITE_MAX_CONCURRENCY=1|GRAPH_WRITE_PROJECT_LOCK_NAMESPACE|GraphWriteProjectLockNamespace" pkg cmd internal deployments/docker-compose.yml` | 检查旧签名和主 compose 旧并发值残留 | 成功，未发现旧 `Acquire(ctx)` 或主 compose `=1` 残留 |
| 7 | `GOCACHE=/tmp/codex-gocache go build ./...` | 全仓编译 | 失败：`unlockAdvisoryLock` 返回两个值但只接一个；已修复 |
| 8 | `gofmt -w pkg/coordination/graph_write_limiter.go && GOCACHE=/tmp/codex-gocache go build ./...` | 修复后格式化并重跑全仓编译 | 成功 |
| 9 | `GOCACHE=/tmp/codex-gocache go vet ./pkg/coordination ./pkg/worker ./cmd/worker` | 用户指定目标包 vet | 成功 |
| 10 | `GOCACHE=/tmp/codex-gocache go test -tags=integration ./pkg/coordination -run TestGraphWriteLimiter -count=1` | 编译 integration 测试并验证 fail-closed 护栏 | 失败但符合预期：缺少 `CS_TEST_STACK=1`，拒绝连接非测试 DB |
| 11 | `GOCACHE=/tmp/codex-gocache go test ./pkg/coordination` | coordination 非集成测试/编译检查 | 成功（无非集成测试文件） |
| 12 | `git diff --stat` / `git diff -- ...` / `git status --short` | 收尾检查改动范围和工作区状态 | 成功 |
