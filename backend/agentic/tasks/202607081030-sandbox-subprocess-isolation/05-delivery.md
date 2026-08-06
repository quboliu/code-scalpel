# 05 交付总结：分析沙箱子进程隔离

## 一、需求分析摘要

本任务要把分析沙箱从同进程 goroutine 执行改为独立子进程执行，解决旧 `ProcessSandbox` 把 rlimit 打到 worker 整进程、超时后 goroutine 无法强杀、cgo/子分析器崩溃会拖垮 worker 的根本问题。验收重点是 per-job 资源限制、进程组 kill、崩溃隔离、跨模式 IR 对账与旧坏实现删除。

## 二、现状分析摘要

旧边界是 `Sandbox.Execute(ctx, func() error)`，闭包无法跨进程，是隔离失败的结构性原因。worker 下游 `validateAnalysisResult`、`graphWriteLimiter`、`writeIRIncrementalForJob` 可保持不动；需要改变的是分析执行入口和分析器注册复用方式。

## 三、设计方案摘要

已按 03-design.md 实施 executor seam：`AnalysisRequest` 输入，`AnalysisRunner.Run` 输出 `*irv1.AnalysisResult`。生产默认 `subprocess`，开发态合法模式为 `inprocess`。`cmd/analyze-runner` 是 worker 镜像内的兄弟二进制，负责自设 rlimit、运行分析器、写出 proto；父进程负责超时、进程组 kill、错误分类与下游写图。

一个设计未展开但必须保留的取舍：`AnalysisRequest` 携带 per-job `EngineFlags`，以延续现有 `engineFlagsForJob` 语义，避免普通 `code_analysis` 被 Joern worker 错误接管，同时保留 deep enrichment 使用 Joern 的行为。

## 四、实施内容

- 新增 `pkg/analyzer/bootstrap.BuildRegistry`，worker 与 analyze-runner 共用同一分析器注册集合。
- 新增 `pkg/sandbox` 的 `AnalysisRunner`、`AnalysisRequest`、分类错误、`InProcessRunner`、Linux/非 Linux `SubprocessRunner`。
- 新增 `cmd/analyze-runner`，支持 `--language/--root/--options-file/--out`、rlimit、自举 registry、`Resolve`、`graded.Wrap`、proto 落盘和 0/3/4/5 退出码。
- Linux subprocess runner 使用 `Setpgid`、`cmd.Cancel`、`WaitDelay` 和 `kill(-pgid, SIGKILL)`，并采集 `Maxrss` 与 exit code 指标。
- worker legacy 与 incremental 两条分析路径均切到 `runner.Run`，下游 IR 校验和写图链路不改。
- `SandboxConfig` 默认改为 `subprocess`，新增 `AnalyzeRunnerPath`；旧 `process/container/none` 在 `sandbox.New` 中兼容映射。
- Dockerfile.worker 与各语言 worker Dockerfile 均编译/COPY `analyze-runner`；compose 文本统一 `SANDBOX_MODE=subprocess`，未执行任何 Docker/Compose。
- 删除旧 `ProcessSandbox`、`ContainerSandbox`、noop 和闭包式 `Sandbox.Execute`。
- 新增 4 个 sandbox Prometheus 指标与对应测试。
- 新增 sandbox 单测和 `integration && linux` 跨模式 IR 计数对账测试，集成入口使用 `CS_TEST_STACK` fail-closed 护栏。

## 五、验证结果

- `gofmt -w ...`：通过。
- `go build ./...`：通过，无输出。
- `go test -race -count=1 ./pkg/sandbox/... ./cmd/analyze-runner/...`：通过，输出 `ok github.com/quboliu/code-scalpel/backend/pkg/sandbox 6.475s`；`cmd/analyze-runner` 无测试文件。
- `go test -count=1 ./pkg/metrics`：通过，输出 `ok github.com/quboliu/code-scalpel/backend/pkg/metrics 0.016s`。
- 手工症状验证：`go run --test-hang` 被进程组 SIGKILL 后 `after_ps=none`，退出状态 137。
- 手工症状验证：`go run --test-forkbomb` 派生 8 个 child pid，进程组被 `kill -KILL -$pgid` 后 `after_ps=none`。

详细证据见 `04-verification.md`，命令流水见 `commands.md`。

## 六、已完成项

- S1-S6 全部代码切片已完成。
- 旧 rlimit-on-self 实现已删除，未保留为 fallback。
- 构建、指定 race 单测、指标测试和手工症状验证已执行。
- 未执行 Docker / Docker Compose，未 push。

## 七、未完成项与组长待验收

- 本机未启动 `CS_TEST_STACK=1` 一次性隔离栈；跨模式 IR 对账测试已写好但未在本机执行。默认不编译该 integration 测试；显式 `-tags=integration` 运行但未设置 `CS_TEST_STACK=1` 时会 `t.Fatal`。
- 组长需要在隔离栈验收 8 语言对账，至少覆盖 go/java/rust/python 真实链路。
- 组长需要投喂真实恶意样本验证：死循环、内存炸弹、畸形/崩溃样本，观察 worker 存活、job 失败可重试、容器内存不被拖垮。

## 八、闭环结论

本轮已完成代码、配置、测试、文档和症状级验证；未执行 `git push`。分析执行边界已从同进程闭包切换为独立 analyze-runner 子进程，资源限制和强制回收作用于子进程/进程组，worker 主进程具备崩溃隔离基础。隔离栈级语言对账和真实恶意样本验证留给组长按设计继续验收。
