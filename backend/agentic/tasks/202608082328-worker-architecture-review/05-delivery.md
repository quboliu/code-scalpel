# 05 交付总结 — Worker 架构调研与合理性评估

## 任务目标

讲清 worker 架构机制（源码为准），评估其架构合理性与纯软部署可行性。纯阅读分析，无代码改动。

## 结论

**1. 架构机制（源码实证，纠正 `docs/architecture/overview.md` 过时点）**

- Worker 是同一个 Go 二进制（`cmd/worker`），`WORKER_MODE` 分 analysis / generation 两种角色，`LANGUAGE` 复制成 8+1 个容器；`deployments/docker/worker-*` 是镜像配方而非独立服务。
- 队列 = PG `jobs` 表：SKIP LOCKED 领取（`pkg/queue/postgres_queue.go:52-115`）、LISTEN/NOTIFY 唤醒 + 轮询兜底、30s 心跳、指数退避重试 3 次、10 分钟 stale reaper 收尸。
- 分析执行三层 fork：worker → `analyze-runner` 沙箱子进程（rlimit，`pkg/sandbox/subprocess.go`）→ 语言引擎子进程（node/tsc、SootUp jar、Joern），IR 统一走 `proto/ir/v1/analysis.proto` 字节流，无 gRPC。jdt.ls / rust-analyzer LSP 路线已退役。
- 业务链路全程无 gRPC：`proto/` 下无任何 `service`/`rpc` 定义，Go 源码无人 import `google.golang.org/grpc`（go.mod 中为 indirect）。**唯一例外**是 OTel trace 上报走 `otlptracegrpc`（`pkg/observability/tracing/provider.go:12,66`，go.mod 唯一直连 gRPC 依赖），属可观测性数据面，且仅在配置 OTLP endpoint 时启用。
- 写图两把 advisory lock：项目级串行锁（`pkg/worker/lock.go`，全程持有）+ Neo4j 写入限流锁（`pkg/coordination/graph_write_limiter.go`，全局槽位 + 项目锁双层 try-lock）。
- generation worker 不走 `pkg/worker`，是四条 2s 轮询回路（generation_runs / artifact 四轨 / paradigm 事件 / hooks）；embedding 实际走 `artifact.enrich` 轨，analysis worker 的 embedding 钩子未接线。

**2. 架构合理性判断：合理，但有边界**

合理依据：每个承重决策与真实约束对得上（量级匹配 PG 队列、工具链互斥驱动语言隔离、rlimit 沙箱最小成本换崩溃隔离、协调语义全是 PG 连接原语不绑架编排层）。

边界条件：吞吐涨两个数量级（PG 队列与写图槽位先成瓶颈）、多租户强隔离合规（rlimit 不够，需容器/VM 级）时需重审。

**3. 实现欠账（不影响架构判断，失败路径会咬人）**

- 全链路无 `recover()`，进程内代码 panic 打挂整个 worker；
- `generation_runs` 无 stale recovery，worker 挂掉 run 永卡 `running`；
- `layout_rebuild` 硬编码 `language="go"`（`internal/models/job.go:58-62`），与语言无关却绑死 go worker；
- pool 扩缩（1-4 goroutine）无资源记账，4 并发子进程理论 8GB，靠容器 mem limit 撞墙兜底；
- `jobs.status='timeout'` 是死枚举；`job_ready_generation` notify 无人 LISTEN。

**4. 纯软部署（无 Docker）可行性：完全可行**

Docker 在此只承担打包/监管/硬化三件可替代的事：systemd template unit（`worker@<lang>.service` + `Restart=always`）替代容器监管；`SystemCallFilter=`/`MemoryMax=`/`User=` 替代 seccomp/资源限/非 root；rlimit 沙箱本是 analyze-runner 自己做的，与容器无关。已验证无障碍点：metrics 端口可配（`cfg.Worker.MetricsPort`）、PG 协调原语与调用方形态无关、SIGTERM 优雅退出兼容 systemd。唯一代码级障碍：`pkg/api/render_proxy.go:23-24` 硬编码 `plantuml-server` / `d2-renderer` 容器名，需 `/etc/hosts` 别名或改 env 配置。真正损失：环境可复现性（compose up → 配置管理）与工具链 namespace 级隔离。

## 关键发现

- 「能轻松脱离 Docker」反过来证明架构健康：分布式协调建立在数据库原语上，而非编排平台特性。
- 系统成熟度短板呈不对称分布：jobs 表有 reaper、generation_runs 没有；分析器有子进程隔离、进程内代码无 recover。失败路径的一致性是后续改进方向。
- 业务链路零 gRPC（proto 无 service 定义，grpc 在 go.mod 为 indirect）；唯一例外是 OTel trace 上报 `otlptracegrpc`（`pkg/observability/tracing/provider.go:66`）。

## 附：研发投入估算（无 AI vs 有 AI）

数据锚点（2026-08-08 实测）：后端 Go 763 文件 ~152K 行（+67K 行测试，385 测试文件）；前端 874 文件 ~158K 行（含 19K 生成）；多语言引擎外部件 TS/Java/Scala 合计 ~3.5K 行；主 compose 25 服务。

- **无 AI 时代**：4–6 人（后端×2、静态分析×1、AI×1、前端×1、DevOps×0.5），15–24 个月，总投入 7–10 人年。下限由技能广度决定（静态分析岗最稀缺），非 LOC 决定。纯维护 2–3 人。
- **有 AI 时代最佳态**：2 人 + 每人 2–3 个 agent（组长 agent 强模型做架构/评审/调试 + 实施 agent fast 档 worktree 并行 + 探索 agent 只读侦察），配任务分级/质量门/证据驱动调试等流程护栏，6–9 个月可达当前完成度。杠杆 4–8×；瓶颈从写代码转移到验证/评审/决策。单人 + AI 可行（本仓库即证据，685 个 agentic 任务目录），但评审带宽与判断盲区是质量天花板，失败路径欠账即其产物。
- 误差声明：±50%，价值在量级判断。

## 验证

纯只读调研，全部结论附 `文件:行号` 证据；关键事实（MetricsPort 可配、渲染地址硬编码、seccomp 位置、gRPC 零业务使用）经 Grep/Read 复核。未做任何代码或配置改动。
