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
