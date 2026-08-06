# 01 需求分析：分析沙箱改独立子进程隔离

- **task-id**：202607081030-sandbox-subprocess-isolation
- **分级**：P（安全边界 + worker 执行模型变更，触及"执行不可信输入"的隔离层）
- **提出背景**：前后端工业级评审（`前后端工业级深度评审报告-20260708.md` G4）判定现有 `pkg/sandbox` 名不副实——它想要的资源限制、超时回收、崩溃隔离三件事，在同进程 goroutine 模型下操作系统层面一件都做不到。

## 一、背景与问题

worker 分析的是**用户上传的任意代码仓库**（不可信输入），当前"沙箱"是同进程 goroutine：

1. `ProcessSandbox.applyLimits()` 用 `syscall.Setrlimit(RLIMIT_CPU/AS/...)` 把限制打在**整个 worker 进程**上（`pkg/sandbox/process_linux.go:64` 起，注释自认 "to the current process"）。rlimit 是按进程生效的内核机制，Go 无"限制单个 goroutine"概念。后果：限制误伤 worker 自身与其它并发任务；且 `Cur==Max` 硬上限普通进程无权调回（需 CAP_SYS_RESOURCE），一旦压低即永久。
2. 超时只是 `select ctx.Done()` 返回 `ErrTimeout`，跑分析的 goroutine **杀不掉**，继续吃 CPU/内存直到进程死亡——任务泄漏累积。
3. 分析管线含大量 cgo（tree-sitter 6 套 grammar、joern/jdt 外呼），cgo 内 segfault `recover()` 接不住 → 一个畸形文件崩掉整个 worker，连带杀死同进程其它租户任务 = 多租户 DoS。
4. `ContainerSandbox` 近似 no-op，真实防线只有 worker 容器一层壳（seccomp），粒度是"整 worker"而非"每任务"。
5. `pkg/sandbox` **零测试覆盖**。

## 二、目标与非目标

### 目标
- G-1：分析在**独立子进程**中执行，rlimit（CPU/内存/FD）精确作用于该子进程，超时可 `SIGKILL` 强制回收（含其派生子进程）。
- G-2：分析子进程崩溃（含 cgo segfault、OOM）**只死子进程**，worker 主进程存活并把该 job 标记为失败重试。
- G-3：把"执行单元"从不可跨进程的闭包 `func() error` 重构为**结构化请求 / IR 产物契约**，形成可替换的 executor seam（为后续 K8s Job-per-task 执行器预留，本任务不实现 K8s）。
- G-4：补齐 `pkg/sandbox`（或其后继包）的测试：超时杀死、内存超限、fork 炸弹、崩溃隔离、退出码映射、**子进程 IR 与进程内 IR 的跨模式一致性对账**。
- G-5：零功能损失——8 种语言（go/java(jdt+soot)/rust/c/cpp/python/ts/polyglot）分析结果与改造前对等。

### 非目标
- 不实现 K8s Job 执行器（仅留接口 seam + 设计说明）。
- 不改 cgroup（容器内非特权无 cgroup 委派权限；per-task 粒度用 rlimit+kill，cgroup 粒度交给 Pod 层）。
- 不改分析器本身的语义与产物 IR schema。
- 不引入 gvisor/Kata（属 Pod 层运行时选择，代码零改动即可叠加，本任务不涉及）。

## 三、用户故事

- 作为平台运营方，当某用户上传死循环 / 内存炸弹 / 畸形源码时，我要该分析任务被限制并按时杀死，**不影响**其它用户正在跑的分析。
- 作为 worker 运维，当某语言分析器 cgo 崩溃时，我要 worker 存活、该 job 进入重试，而不是整个 worker 容器重启拖垮在跑任务。
- 作为后续做 K8s 弹性的工程师，我要执行层是可替换接口，能加 `K8sJobRunner` 而不动分析器与队列。

## 四、输入 / 输出

- 输入：`AnalysisRequest{ Language, RootDir, Options(json), JobID, ProjectID }` + 资源上限配置。
- 输出：`*irv1.AnalysisResult`（proto）或分类错误（超时 / 资源超限 / 分析器缺失 / 分析失败 / 子进程崩溃）。

## 五、影响范围

- `pkg/sandbox` → 重构为 executor 抽象（拟新命名 `pkg/analyzerun` 或保留 `pkg/sandbox` 但换接口，见 03）。
- `cmd/analyze-runner`（新增二进制）。
- `cmd/worker/main.go`（分析器注册块抽出复用 + 装配新 runner）。
- `pkg/worker/worker.go:1184`（分析执行调用点）。
- `internal/config/config.go` SandboxConfig（mode 取值与新字段）。
- `deployments/docker/Dockerfile.worker*`（编译并内置 analyze-runner 二进制）。
- `deployments/docker-compose*.yml`（SANDBOX_MODE）。

## 六、约束

- 遵循仓库纪律：根本解、零功能损失、对等才许 cutover、strangler 旧路仅作补对等窗口。
- 子进程与 worker **同容器镜像**（analyze-runner 是 worker 的兄弟二进制，各语言运行时 JDT/joern/rust-analyzer/node 已在镜像内，无额外打包）。
- 隔离栈验证走 `CS_TEST_STACK=1`，用完即焚，不碰主栈卷。
- 平台 Linux 主，`process_other.go` 非 Linux 保留降级但明确告警。

## 七、风险（详见 03 回滚 / 灰度）

- R1：子进程 IPC / rlimit / 进程组 kill 实现有平台细节坑（Go `exec.Cmd.Cancel/WaitDelay`、`Setpgid`、`kill(-pgid)`）。
- R2：双层 exec（worker→runner→joern/jdt）路径变长，需验证已有外呼分析器仍正常。
- R3：cutover 若未达 8 语言对等即切，造成分析回归。

## 八、验收标准

1. `SANDBOX_MODE=subprocess` 下：注入死循环样本 → 到点被 SIGKILL，worker 存活，job 标记 timeout 失败可重试（隔离栈实测，非单测）。
2. 注入内存炸弹样本 → 子进程撞 RLIMIT_AS 失败，worker 内存不受影响。
3. 注入触发 cgo 崩溃样本 → 子进程非零退出，worker 存活。
4. 同一样例仓库分别经 inprocess 与 subprocess 两模式分析，产出 IR 节点/边**逐类计数一致**（跨模式对账，覆盖 8 语言中至少 go/java/rust/python 四条真实链路）。
5. `pkg/sandbox`（后继包）测试覆盖以上路径，`go test -race` 绿；fail-closed（集成测试连不上依赖 `t.Fatal` 非 `t.Skip`）。
6. 旧的 rlimit-on-self `ProcessSandbox` 删除，不留为"降级 fallback"（它是坏的，非合法模式）。
