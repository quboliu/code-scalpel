# 02 现状分析：分析沙箱与 worker 执行链

## 一、当前实现位置

| 组件 | 路径 | 规模/关键行 |
| --- | --- | --- |
| 沙箱接口 | `pkg/sandbox/sandbox.go` | 50 行，`Sandbox.Execute(ctx, fn func() error)` + `Mode()` + `New()`/`MustNew()` |
| 进程沙箱(Linux) | `pkg/sandbox/process_linux.go` | 115 行，`applyLimits()` 对**当前进程** Setrlimit；`Execute` 同进程 goroutine + select 超时 |
| 进程沙箱(非Linux) | `pkg/sandbox/process_other.go` | 49 行，仅 timeout |
| 容器沙箱 | `pkg/sandbox/container.go` | 48 行，近 no-op，只加 timeout |
| noop | `pkg/sandbox/noop.go` | 16 行，直接 `fn()` |
| 配置 | `internal/config/config.go:333-345` | `SandboxConfig{Mode,CPUTimeLimit,MemoryLimit,FileLimit,AnalysisTimeout}`，默认 `Mode=process` |
| worker 装配 | `cmd/worker/main.go:197` | `sb := sandbox.MustNew(cfg.SandboxConfig)` |
| worker 调用点 | `pkg/worker/worker.go:1184` | `w.sandbox.Execute(ctx, func() error { ... selectedAnalyzer.Analyze(ctx, tempDir) ... })` |

## 二、关键路径与调用链

```
worker.executeJobLegacy (worker.go:1156)
  ├─ downloadSource(ctx, job) → tempDir（S3 下 zip + 解压，带 zip-bomb 防护）
  ├─ reconcileJobLanguageWithSource
  └─ w.sandbox.Execute(ctx, fn):                 ← 沙箱边界（当前=同进程）
        selectedAnalyzer := w.analyzerForJob(job)
        if OptionsAnalyzer && job.Options != "":
            result = optAz.AnalyzeWithOptions(ctx, tempDir, job.Options)
        else:
            result = selectedAnalyzer.Analyze(ctx, tempDir)
  → validateAnalysisResult
  → graphWriteLimiter.Acquire (Postgres advisory lock)
  → writeIRIncrementalForJob → Neo4j
```

## 三、可复用的既有资产（关键——本任务不是从零发明 IPC）

1. **out-of-process + proto IR 交换已有先例**：
   - `pkg/analyzer/javasoot/analyzer.go:96` — exec SootUp fat-jar，`proto.Unmarshal(stdout.Bytes(), &result)`
   - `pkg/analyzer/typescript/analyzer.go:88` — exec tsc 分析器，`proto.Unmarshal(stdout)`
   - `pkg/analyzer/joern/analyzer.go:172-177` — exec joern，`os.ReadFile(outPath)` → `proto.Unmarshal`
   - `cmd/ir-inspect/main.go` — 证明 IR proto 落盘/回读成熟：`os.ReadFile → proto.Unmarshal(&irv1.AnalysisResult)`
   → 结论：`*irv1.AnalysisResult` 经文件/stdout 以 protobuf 跨进程交换是本仓既定模式，子进程 runner 复用即可。

2. **分析器注册块是自包含、可复用的**（`cmd/worker/main.go:125-148`）：注册 javajdt/javasoot/rustanalyzer/typescript/4×joern/polyglot + `EngineFlags` + `analyzer.Resolve` + `graded.Wrap`。可原样抽成共享函数供 worker(inprocess) 与 analyze-runner 共用，零分叉。

3. **IR 契约校验**（`pkg/ircontract`）在写图前已存在（`validateAnalysisResult`），子进程产出的 IR 回到父进程后仍走同一校验，无需在子进程重复。

## 四、已知问题（对应评审 G4）

- rlimit 作用域错误（进程级打在整 worker）。
- goroutine 超时不可 kill，资源泄漏。
- cgo 崩溃无隔离，拖垮整 worker。
- ContainerSandbox 空壳。
- 零测试。

## 五、影响上下游

- 上游：`downloadSource` 产出的 `tempDir` 需能被子进程读取（同容器同文件系统，天然满足）。
- 下游：子进程产出 IR 回父进程后，`validateAnalysisResult` / `graphWriteLimiter` / `writeIRIncrementalForJob` 链路**完全不变**——沙箱边界内聚在 `Execute` 一处，改造面收敛。
- 配置：`SandboxConfig.Mode` 现默认 `process`（坏实现）；改造后需重定义合法 mode 集。
- 部署：worker 各语言镜像需新增 analyze-runner 二进制（Dockerfile 改动，非运行时依赖变更）。

## 六、非 Linux / dev 路径

- 本机开发多为 Linux 容器；`inprocess` 模式（直接调分析器，等价现 noop 语义）作为 dev/test 合法模式保留——它不是"降级"，是"不需要隔离的开发态"。
- 非 Linux（`process_other.go`）：subprocess 模式的 rlimit 不可用部分明确告警并降级为"子进程 + 超时 kill（无 rlimit）"，仍优于现状（至少进程隔离 + 可 kill）。
