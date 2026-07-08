# 03 方案设计：分析沙箱子进程隔离 + executor seam

## 一、候选方案对比

| 方案 | 隔离力度 | 改造面 | K8s 演进 | 结论 |
| --- | --- | --- | --- | --- |
| A. 保留闭包，进程内加 GOMEMLIMIT + 更细 rlimit | 无（仍进程级/不可 kill/无崩溃隔离） | 小 | 不通 | 否决——治标，OS 层不成立 |
| B. 每分析器各自 exec（推广 soot/joern 模式到 go/treesitter） | 中（分散在各分析器） | 大且分散，8 处各写一遍 | 不统一 | 否决——违背"回共享组件做根本解" |
| **C. 统一 executor seam：把闭包换成结构化请求，subprocess runner 统一 exec 一个 analyze-runner 二进制** | **强（进程边界+rlimit-on-child+killable+崩溃隔离）** | 中，收敛在沙箱边界一处 | **加 K8sJobRunner 即可，additive** | **采纳** |

## 二、最终方案（C）

### 2.1 新抽象：AnalysisRunner（替换闭包式 Sandbox.Execute）

闭包 `func() error` 无法跨进程，是现设计不可隔离的根因——**移除它就是修复**。新接口以结构化请求 / IR 产物为契约：

```go
// pkg/sandbox（沿用包名，接口换代）或新包 pkg/analyzerun
type AnalysisRequest struct {
    Language  string
    RootDir   string          // worker downloadSource 产出的 tempDir
    Options   json.RawMessage // 对应 OptionsAnalyzer；空则走普通 Analyze
    JobID     string
    ProjectID string
}

type AnalysisRunner interface {
    Run(ctx context.Context, req AnalysisRequest) (*irv1.AnalysisResult, error)
    Mode() string
}
```

分类错误（`errors.Is` 可判别）：`ErrTimeout`（被我方 kill）、`ErrResourceLimit`（撞 rlimit）、`ErrAnalyzerNotFound`、`ErrAnalysisFailed`、`ErrRunnerCrashed`（子进程非零/信号退出）。

### 2.2 三个实现

**(a) InProcessRunner**（mode `inprocess`，兼容旧 `none`）
- 直接在 worker 进程内 `Resolve → graded.Wrap → Analyze/AnalyzeWithOptions`，等价现 NoopSandbox 语义。
- 定位：dev/test 合法模式（**非降级**，是"无需隔离的开发态"）。分析器注册复用 §2.4 共享块。

**(b) SubprocessRunner**（mode `subprocess`，生产默认）
- `exec.CommandContext(ctx, analyzeRunnerPath, args...)` fork/exec `cmd/analyze-runner`。
- 传参：`--language --root <tempDir> --options-file <tmp> --out <tmp.bin> --cpu-limit --mem-limit --file-limit`（options/out 用临时文件，避免超大 JSON/argv 限制；out 由父进程建临时文件并在结束后清理）。
- **进程组 + 强制回收**：`cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}`；超时/取消时 `syscall.Kill(-cmd.Process.Pid, SIGKILL)` 杀整个进程组（连带 runner 派生的 joern/jdt 子进程）；用 Go 1.20+ 的 `cmd.Cancel = func() error { return syscall.Kill(-pgid, SIGKILL) }` + `cmd.WaitDelay = 5*time.Second` 兜底。
- **退出码语义**（父进程据此分类）：0=成功读 out；3=analyzer-not-found；4=analysis-failed；5=resource-limit（子进程捕获 setrlimit 触发的失败）；被信号杀（`ProcessState.Signaled()` 且 SIGKILL 且我方触发超时）=ErrTimeout；其它信号（SIGSEGV 等 cgo 崩溃）=ErrRunnerCrashed。
- **用量采集**：`cmd.ProcessState.SysUsage().(*syscall.Rusage)` 取 Maxrss/Utime/Stime → metrics（兼作未来配额基础）。
- stderr 透传到 worker 日志（带 job_id 前缀），stdout 保留给潜在流式（本期 out 走文件）。

**(c) K8sJobRunner**（本期**不实现**，仅在接口注释 + 本设计留 seam）
- 未来实现：把 analyze-runner 打成 K8s Job（同镜像），`Run` 提交 Job + watch 完成 + 从共享卷/对象存储取 IR。因契约已是"给目录还 IR 文件"，为 additive，不动分析器与队列。

### 2.3 新二进制 cmd/analyze-runner

单次分析执行体，`main()` 顺序：
1. **第一件事**：解析 `--cpu/mem/file-limit`，对**自身**（此刻 self==task，rlimit 语义正确）`syscall.Setrlimit(RLIMIT_CPU, RLIMIT_AS, RLIMIT_DATA, RLIMIT_NOFILE)`；失败非致命但告警。
2. `os.Setenv` 传入必要配置；注册分析器（复用 §2.4 共享块，engineFlags 从 flag/env 还原）。
3. `az := Resolve(reg, lang, flags)`；nil → exit 3。`az = graded.Wrap(az, lang)`。
4. 读 `--options-file`；`AnalyzeWithOptions` 或 `Analyze(ctx, root)`；分析 error → exit 4。
5. `proto.Marshal(result)` → 写 `--out`；成功 exit 0。
6. 崩溃（cgo segfault）→ 进程自然被信号杀，父进程识别。
- **不连 DB/Neo4j/S3**：runner 只做"目录 in → IR 文件 out"的纯计算，最小攻击面 + 最少依赖。写图仍由父 worker 做。

### 2.4 消除注册分叉：抽共享注册函数

把 `cmd/worker/main.go:125-148` 的注册块抽为可复用函数，供 worker(inprocess) 与 analyze-runner 共用（单一真源，防漂移）：

```go
// 建议置于 pkg/analyzer/bootstrap 或 pkg/worker/analyzerset
func BuildRegistry(flags analyzer.EngineFlags, logger *slog.Logger) *analyzer.Registry
```

worker 与 runner 都调它，保证两模式分析器集合、路由优先级、graded 包装**完全一致**——这是"跨模式 IR 一致性对账"（验收4）能成立的前提。

### 2.5 worker 调用点改造（worker.go:1184）

```go
result, err = w.runner.Run(ctx, sandbox.AnalysisRequest{
    Language: w.language, RootDir: tempDir, Options: json.RawMessage(job.Options),
    JobID: job.ID.String(), ProjectID: job.ProjectID.String(),
})
// 错误分类映射到既有 job 失败语义：
//   ErrTimeout      → "analysis timed out"（可重试）
//   ErrResourceLimit→ "resource limit exceeded"（可重试）
//   ErrRunnerCrashed→ "analyzer crashed"（可重试，worker 存活）
//   ErrAnalysisFailed/NotFound → 原有失败语义
```
下游 `validateAnalysisResult / graphWriteLimiter / writeIRIncrementalForJob` **不动**。

### 2.6 配置变更（internal/config/config.go）

```go
type SandboxConfig struct {
    Mode string `env:"SANDBOX_MODE" envDefault:"subprocess"` // inprocess | subprocess（旧 process/container/none 做兼容映射：process→subprocess，none→inprocess，container→subprocess）
    AnalyzeRunnerPath string `env:"ANALYZE_RUNNER_PATH" envDefault:"/app/analyze-runner"`
    CPUTimeLimit int   `env:"SANDBOX_CPU_LIMIT" envDefault:"300"`
    MemoryLimit  int64 `env:"SANDBOX_MEMORY_LIMIT" envDefault:"2147483648"`
    FileLimit    int   `env:"SANDBOX_FILE_LIMIT" envDefault:"1024"`
    AnalysisTimeout time.Duration `env:"SANDBOX_TIMEOUT" envDefault:"5m"`
}
```
兼容映射写在 `New()`，旧 env 值不报错、平滑过渡（strangler 窗口）。

### 2.7 可观测性

新增 Prometheus 指标（`pkg/metrics`）：
- `sandbox_analysis_duration_seconds{language,mode}`（Histogram）
- `sandbox_analysis_killed_total{language,reason}`（timeout/resource/crash）
- `sandbox_child_maxrss_bytes{language}`（Gauge，getrusage）
- `sandbox_child_exit_code{language,code}`（Counter）

## 三、实施切片（垂直，可分次验收）

- **S1 抽象与接口**：`AnalysisRunner` 接口 + `AnalysisRequest` + 分类错误 + `InProcessRunner`；worker 调用点切到 runner（inprocess 模式先跑通，保证零回归）。抽 §2.4 共享注册。
- **S2 runner 二进制**：`cmd/analyze-runner` + rlimit 自应用 + proto 落盘 + 退出码语义。
- **S3 SubprocessRunner**：fork/exec + Setpgid + 超时 kill 进程组 + WaitDelay + rusage + stderr 透传 + 错误分类。
- **S4 配置/装配/镜像**：SandboxConfig 改造 + 兼容映射；`cmd/worker/main.go` 装配 runner；Dockerfile.worker* 编译内置 analyze-runner；compose SANDBOX_MODE。
- **S5 测试**：见第五节。
- **S6 清理**：删除旧 `ProcessSandbox`（rlimit-on-self）与 `ContainerSandbox` 空壳；`process_other.go` 改为 subprocess 无-rlimit 降级。

## 四、变更点清单

| 文件 | 动作 |
| --- | --- |
| `pkg/sandbox/runner.go`(新) | AnalysisRunner 接口 + 请求/错误类型 + New() 工厂 |
| `pkg/sandbox/inprocess.go`(新) | InProcessRunner |
| `pkg/sandbox/subprocess_linux.go`(新) | SubprocessRunner（Setpgid/kill/rusage） |
| `pkg/sandbox/subprocess_other.go`(新) | 非 Linux 降级（子进程+kill，无 rlimit） |
| `pkg/sandbox/{process_linux,process_other,container,noop}.go` | 删除/收敛（S6） |
| `cmd/analyze-runner/main.go`(新) | 单次分析执行体 |
| `pkg/analyzer/bootstrap/registry.go`(新，或 worker 内) | 共享注册函数 |
| `cmd/worker/main.go` | 用共享注册 + 装配 runner |
| `pkg/worker/worker.go:1184` | 调用点切 runner + 错误分类 |
| `internal/config/config.go` | SandboxConfig 改造 + 兼容映射 |
| `pkg/metrics/*` | 4 个新指标 |
| `deployments/docker/Dockerfile.worker*` | 编译并 COPY analyze-runner |
| `deployments/docker-compose*.yml` | SANDBOX_MODE=subprocess |

## 五、验证方案（对应 01 验收；含三铁律）

单测（`go test -race`，`pkg/sandbox`）：
- SubprocessRunner 超时：exec 一个 `--test-hang` 模式的 runner（或 sleep stub）→ 断言到点 SIGKILL、返回 ErrTimeout、进程确已回收（wait 无泄漏）。
- 内存超限：`--test-memhog` → 断言 ErrResourceLimit。
- fork 炸弹：`--test-forkbomb` → 进程组 kill 后无残留子进程。
- 崩溃隔离：`--test-crash`（触发 panic/segfault）→ ErrRunnerCrashed，父进程存活。
- 退出码映射矩阵：3/4/5/0 各一例。
- proto roundtrip：runner 产出 out 文件 → 父 Unmarshal 与直接 Analyze 结果 DeepEqual。

集成（`CS_TEST_STACK=1`，fail-closed，连不上依赖 `t.Fatal`）：
- **跨模式 IR 对账**（三铁律"重构行为保持"）：同一 seed 仓库分别经 inprocess / subprocess 分析，`tests/graphtest` 断言节点/边逐类计数一致，覆盖 go/java/rust/python 四条真实链路。

症状级验证（非"代码能跑"）：
- 隔离栈起 subprocess worker，喂死循环/内存炸弹/畸形样本，观测：worker 存活、job 失败可重试、容器内存不被子进程拖垮（`docker stats` + 日志）。

## 六、兼容性与回滚

- **灰度**：SANDBOX_MODE 默认值改动前，先在隔离栈以 subprocess 跑通 8 语言对账；生产 compose 分语言逐个切（先 go，再 python/rust，最后 jdt/soot/joern 双层 exec 路径）。
- **回滚**：SANDBOX_MODE=inprocess 立即回到进程内执行（等价旧 noop 语义，功能不丢，只是无隔离）——因此 cutover 前 inprocess 必须已被验证对等。旧 `ProcessSandbox` 不作为回滚目标（它是坏的）。
- **strangler**：S1-S6 期间 inprocess 与 subprocess 并存；subprocess 达 8 语言对等后方将默认切 subprocess 并删旧沙箱。

## 七、P 级附加（高风险改动）

- **风险评估**：见 01 第七节 + 本文六节。核心风险是子进程控制的平台细节与双层 exec 路径。
- **回滚方案**：env 单值切 inprocess，秒级；镜像回滚到不含 analyze-runner 的上一版。
- **灰度/分批**：按语言分批切，go 先行。
- **监控观察点**：`sandbox_analysis_killed_total`（异常升高=样本或阈值问题）、`sandbox_child_maxrss_bytes`（贴近 mem-limit=需调阈值）、worker 存活率/重启次数（崩溃隔离是否生效）、job 失败率分模式对比。

## 八、K8s 兼容性说明（seam 证明）

子进程活在 worker Pod 容器/cgroup 内，对 kubelet 透明。隔离三层同心圆：Pod 层（`resources.limits`+securityContext seccomp/非root/只读rootfs/pids limit+NetworkPolicy 禁出网）／子进程层（rlimit+killable+getrusage，Pod 层给不了的单任务粒度）／未来 Job-per-task（K8sJobRunner，因契约已是"目录 in / IR 文件 out"故 additive）。容器内非特权做不了 per-task cgroup 与 network namespace——设计已把这两者上移 Pod 层，不依赖它们。想要更硬隔离时 Pod 加 `runtimeClassName: gvisor` 即可，代码零改动。
