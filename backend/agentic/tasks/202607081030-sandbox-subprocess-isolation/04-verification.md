# 04 部署与验证：分析沙箱子进程隔离

## 文档信息

- Task ID: `202607081030-sandbox-subprocess-isolation`
- 日期: 2026-07-08
- 执行环境: 本地 worktree
- Docker / Compose: 未执行任何 `docker` 或 `docker compose` 命令

## 一、构建验证

命令：

```bash
go build ./...
```

真实结果：通过，无输出。

## 二、必跑 race 测试

命令：

```bash
go test -race ./pkg/sandbox/... ./cmd/analyze-runner/...
```

真实输出：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/sandbox	8.743s
?   	github.com/quboliu/code-scalpel/backend/cmd/analyze-runner	[no test files]
```

覆盖项：

- subprocess timeout：`--test-hang` 被 runner 超时杀死，返回 `ErrTimeout`。
- memory limit：`--test-memhog` 撞 rlimit 后映射为 `ErrResourceLimit`。
- forkbomb / process group：`--test-forkbomb` 派生子进程后，由父 runner 按进程组杀死。
- crash isolation：`--test-crash` 触发子进程信号崩溃，父测试进程存活并映射 `ErrRunnerCrashed`。
- exit code matrix：0 / 3 / 4 / 5 映射成功、分析器缺失、分析失败、资源限制。
- proto roundtrip：runner 写出 `AnalysisResult` proto，父进程成功 unmarshal。

## 三、补充单测

命令：

```bash
go test ./pkg/worker ./pkg/metrics
go test ./internal/config
```

真实输出：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/worker	(cached)
ok  	github.com/quboliu/code-scalpel/backend/pkg/metrics	(cached)
ok  	github.com/quboliu/code-scalpel/backend/internal/config	(cached)
```

目的：验证 worker runner 调用点、新增 sandbox metrics、SandboxConfig 默认值与兼容字段。

## 四、手工症状验证

### 进程组 SIGKILL + ps 无残留

命令摘要：临时构建 `analyze-runner`，用 `setsid` 启动 `--test-forkbomb --test-pid-file`，拿到 runner pid 与 8 个 child pid 后执行 `kill -KILL -<runner_pid>`，再用 `ps -p` 轮询确认无残留。

真实输出：

```text
runner_pid=209801
child_pids=209810 209811 209812 209813 209814 209815 209816 209817 
ps residual check: none
```

结论：进程组 kill 能回收 runner 派生子进程，无 child pid 残留。

### `go run --test-hang` SIGKILL

命令：

```bash
timeout -s KILL 2s go run ./cmd/analyze-runner --test-hang
```

真实输出：

```text
/bin/bash: line 2: 210900 Killed                  timeout -s KILL 2s go run ./cmd/analyze-runner --test-hang
timeout_exit_status=137
```

结论：hidden hang 模式能被外部 SIGKILL 终止；退出码 137 符合 SIGKILL 症状。

## 五、集成对账测试状态

已新增 `pkg/sandbox/cross_mode_integration_test.go`，build tag 为 `integration && linux`，入口调用 `tests/testutil.RequireTestStack(t)`，没有 `CS_TEST_STACK=1` 会 fail-closed。

本机未执行隔离栈对账；原因是本任务硬约束禁止执行 Docker / Docker Compose，本机也未设置 `CS_TEST_STACK=1`。留给组长在一次性隔离栈中执行 8 语言或至少 go/java/rust/python 对账验收。

## 六、组长 review 验收与修复（2026-07-08）

组长逐文件复核 codex 实现，独立重跑 `go build ./...` + `go test -race ./pkg/sandbox/... ./cmd/analyze-runner/... ./pkg/metrics/...`（全绿，sandbox -race 6.7s 真子进程测试）。核验通过项：

- 旧闭包沙箱（`sandbox.go`/`process_linux.go`/`container.go`/`noop.go`）确已删除，未留 fallback。
- `SubprocessRunner`：`Setpgid` + `kill(-pgid, SIGKILL)` 进程组回收 + `WaitDelay` + `getrusage` Maxrss + stderr 透传 + 五类错误分类；超时经 `runCtx.Err()` 判定，正确。
- `analyze-runner`：`run()` 第一件事 `applyResourceLimits`（self==task，rlimit 语义正确），不连 DB/Neo4j/S3，退出码用共享 `sandbox.RunnerExit*` 常量。
- 两条分析路径（`worker.go` legacy + `incremental_executor.go:426`）执行均走 runner；`analyzerForJob` 仅用于 metadata 身份，非执行。
- forkbomb 测试对孙子进程 PID 逐个 `Kill(pid,0)` 独立验活，真验证进程组清理。
- 配置兼容映射（`process→subprocess`/`none→inprocess`，默认 subprocess）、Dockerfile 编译并 COPY `/app/analyze-runner` + `ANALYZE_RUNNER_PATH`、compose `SANDBOX_MODE=subprocess`、`worker.New` 按配置构造 runner 注入 `w.runner` 并日志打印 mode——生产不会静默降级到 inprocess。

**发现并修复的一处功能回归（零功能损失红线）**：

- 问题：codex 的 `InProcessRunner`（`inprocess.go`）与 `analyze-runner/main.go` 在 options 路径直接调用**未包装的** `primary.AnalyzeWithOptions()`，绕过了 `graded.Wrap`。而 `graded.Wrap` 不只是 metrics 包装，它提供**结构化 Tree-sitter 降级**（primary 失败时回退到非空的结构级 IR）。因此 Go + 带 options 的 job 一旦 primary（SSA）失败，会直接失败而非降级——违反「零功能损失 / 不许把优雅降级当借口」。影响面：仅 Go（唯一实现 `OptionsAnalyzer` 者）+ 带非默认 options + primary 失败。
- 修复（回共享组件 `graded` 做根本解）：给 `graded.Analyzer` 增加 `AnalyzeWithOptions`，转发 primary 的 options 分析并保留同样的结构化降级；两个 runner 调用点改为**先 `graded.Wrap` 再按 options 路由**（wrapped analyzer 已实现 options 契约）。既 honor options 又保住 fallback，严格优于改造前（改造前 options 对 graded 分析器实际是死的，被静默忽略）。
- 回归测试：新增 `pkg/analyzer/graded/options_fallback_test.go`（4 例：primary 失败→降级、成功→honor options、ctx 取消→不降级透传原错、空 options→走 plain Analyze）+ 编译期 `var _ optionsCapable = (*Analyzer)(nil)`。
- 修复后重跑 `go build ./...` + `go test -race ./pkg/analyzer/graded/... ./pkg/sandbox/... ./cmd/analyze-runner/... ./pkg/worker/...` 全绿。

**仍留待组长在隔离栈验收（未做，不以单测替代症状级验证）**：真实恶意样本（死循环/内存炸弹/畸形崩溃）在 deployed worker 上的症状验证；8 语言（至少 go/java/rust/python）跨模式 IR 对账（需 `CS_TEST_STACK=1` 一次性栈 + Postgres/Neo4j/MinIO）；worker 镜像含 analyze-runner 的 docker build。
