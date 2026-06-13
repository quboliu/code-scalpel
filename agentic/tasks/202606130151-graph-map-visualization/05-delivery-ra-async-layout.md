# 05 交付（切片 RA：手动重建布局异步化 / 方案二）

> 状态：代码完成 + Go 单测（worker 分支 + server 入队 + 后置钩子防重）全绿 + 前端 build 绿。
> 不碰 live docker 栈；端到端 live 验收（点重建→入队→worker 跑→轮询变绿）留给 Fable。
> 不在范围：R2 瓦片 proto / ELK CLI 本身 / deck.gl 渲染（另切片）。

## 1. 需求与范围

R1 已把布局引擎换成 ELK（Node 程序，靠子进程跑）。但 API server 跑 distroless 镜像、起不了 node，
而旧的 `RebuildProjectLayout` 端点在 server **进程内**直接调 `ComputeProjectLayout` → 起 ELK 子进程，
在 distroless 必失败。用户拍板**方案二**：server 收到「重建布局」请求只**入队**一个 job，由**持有
layoutPrecomputer 的 worker**（镜像内置 node）执行；前端用**轮询**追状态（项目无 SSE/WS 基建）。

## 2. 现状（改前）

- job 队列：`internal/models/job.go` 的 `JobType` 枚举；language worker（`pkg/worker/worker.go`）按
  `w.language` Dequeue，Dequeue SQL **只按 created_at 排序、不看 priority**。
- `executeJob`(789) 假定都是 code_analysis（下源码 + 跑分析器）；成功后 `processNextJob` 跑 5 个后置钩子
  （publishAnalysisCompleted / triggerInsightsPrebuild / triggerLayoutPrecompute / triggerArtifactDispatch /
  triggerEmbeddingGeneration）+ NotifyJobCompleted（通知 server 失效缓存）。
- server `RebuildProjectLayout`(service.go 206) 用进程内 goroutine 跑 ComputeProjectLayout（in-memory map 守卫）；
  router.go 还给 server 注入了一个 ELK precomputer（distroless 下会炸）。
- artifact status `knowledgeGraphStatus` 靠 `graph_version == layout_version` 对比报 generating/success。

## 3. 设计落地

### A. 新 job 类型（internal/models/job.go）
- `JobTypeLayoutRebuild = "layout_rebuild"`。
- `LayoutRebuildWorkerLanguage = "go"`：入队的 Language 值（go worker 必然在部署里、且布局与源码语言无关）。
- `LayoutRebuildOptions{AnalysisVersion string}`：Job.Options(JSON) 载荷，server 写、worker 读，**两端共用同一结构防漂移**。

### B. worker 执行（pkg/worker/worker.go）
- `executeJob` 开头拦截：`if job.JobType == layout_rebuild → executeLayoutRebuild`（不下源码不跑分析器）。
- `executeLayoutRebuild`：版本优先取 Options.AnalysisVersion，缺失则回退 `latestCodeAnalysisVersion`
  （**只按 code_analysis + success 过滤**，避免误用 artifact/hook/layout_rebuild 的 completed_at）；
  `UpdateProgress(10)`；从传入 ctx 派生 `layoutBuildTimeout` 超时 → `ComputeProjectLayout(runCtx,...)`。
  **ctx 全程响应**：worker 关停或超时都能中断布局计算。

### C. 后置钩子防重
- 5 个 trigger 函数各加 `if job.JobType == layout_rebuild { return }`（防御纵深 + 各自可单测）。
- layout_rebuild job **不二次触发布局/产物/嵌入/洞察/事件**；但 NotifyJobCompleted **保留**（让 server 失效项目缓存，
  新布局立即可见）——等价替代旧进程内的 `InvalidateProjectCaches`。

### D. 语言路由
- 入队 Language="go" → 只有 go language worker 会 Dequeue（generation worker 走 job_type 集合、不碰它）。
- 部署确认：`deployments/docker-compose.yml` 有 `LANGUAGE=go` worker；`cmd/worker/main.go` 给**每个** language worker
  都注入了 layoutPrecomputer（含 ELK + 瓦片）。

### E. server 入队（pkg/api/graph/service.go）
- `RebuildProjectLayout` 改为：owner 校验 → `latestCodeAnalysisVersion`（空则 `ErrNoSuccessfulAnalysisForLayout`→409）
  → **事务内** in-flight 去重（已有 pending/processing 的 layout_rebuild → `LayoutRebuildAlreadyRunning`）→ 入队 job
  （analysis_version 进 Options，Language=go）→ `NotifyJobReady("go")` 唤醒 worker → 返回 `LayoutRebuildStarted`(202)。
- 删除进程内老路径：`runLayoutRebuild` / `markLayoutRebuildRunning` / `clearLayoutRebuildRunning` /
  `layoutPrecomputer` 字段+接口+`WithLayoutPrecomputer` / `ErrLayoutPrecomputerUnavailable` / `defaultLayoutRebuildTimeout`。
- router.go 删除给 server 注入 ELK precomputer 的整块 + 3 个不再使用的 import（graphlayout/elklayout/maptile）。
  **server 不再起任何 node 子进程**。

### F. 前端轮询（web/app）
- **无 FE 代码改动**：rebuild 按钮已调 `api.graph.rebuildLayout` + onSuccess 失效 `artifact-product-status`；
  该 query 已有 `refetchInterval: some(item.status==='generating') ? 5000 : false`。
- 关键 enabler 在后端 `pkg/api/artifact/status.go`：手动重建**不改 analysis 版本**，单靠版本对比永远不会变 generating，
  故新增 `hasInflightLayoutRebuild` —— 有 pending/processing 的 layout_rebuild job 时把知识图谱格子报 `generating`
  （CanRerun=false）。于是：点重建 → 入队 → 状态变 generating → 前端自动 5s 轮询 → job 完成 → 回落版本对比(success) → 停轮询。

### G. AutoMigrate
- 无 schema 变更（复用既有 jobs 表与 options 列），无新列注册。

## 4. 改动位置（文件:行 为改后大致位置）

- `internal/models/job.go`:36-58 — JobTypeLayoutRebuild + LayoutRebuildWorkerLanguage + LayoutRebuildOptions。
- `pkg/worker/worker.go`:
  - executeJob 拦截 + executeLayoutRebuild + latestCodeAnalysisVersion（约 793-880）。
  - 5 个 trigger 的 layout_rebuild guard（publishAnalysisCompleted / triggerInsightsPrebuild /
    triggerLayoutPrecompute / triggerArtifactDispatch / triggerEmbeddingGeneration）。
  - import 加 `errors`。
- `pkg/api/graph/service.go`:187-247 RebuildProjectLayout（入队）+ latestCodeAnalysisVersion；删除旧路径与字段。
- `pkg/api/graph/handler.go`:165 区 — 删 ErrLayoutPrecomputerUnavailable 分支。
- `pkg/api/router.go`:539 区 — 删进程内 precomputer 注入 + 3 import。
- `pkg/api/artifact/status.go`:188 区 + 文件尾 hasInflightLayoutRebuild。
- 测试：`pkg/worker/layout_rebuild_test.go`（新）、`pkg/api/graph/layout_rebuild_test.go`（重写为入队断言）。

## 5. 验证结果（原文见 commands.md RA-2..RA-8）

- `go build ./...`：通过。
- `go vet ./pkg/worker/... ./pkg/api/graph/... ./pkg/api/artifact/... ./internal/models/...`：通过。
- worker：`TestExecuteJobLayoutRebuildUsesOptionsVersion` / `...FallsBackToLatestCodeAnalysis` /
  `...NoVersionFails` / `TestPostSuccessHooksSkippedForLayoutRebuild` / `TestPostSuccessHookDispatchesForCodeAnalysis`
  —— 5/5 PASS。
- server：`TestRebuildProjectLayout{RequiresOwner,EnqueuesJob,UsesLatestSuccessfulCodeAnalysisVersion,
  ReturnsAlreadyRunning,RequiresSuccessfulAnalysis,HandlerReturnsAccepted,HandlerConflictWithoutAnalysis}` —— 7/7 PASS。
- 回归：`go test ./pkg/api/... ./pkg/worker/... ./internal/models/... ./pkg/queue/...` 无 FAIL。
- 前端：`npm run build` 通过。

## 6. 风险自评

- **in-flight 判断**：用「DB 计数 pending/processing 的 layout_rebuild job」+ 事务内 count+insert。sqlite 天然串行；
  多副本 Postgres READ COMMITTED 下仍存在极窄竞态（两请求同时 count=0），但布局重建**幂等**（同版本重算结果一致），
  重复 job 仅浪费一次算力 + UI 按钮在 in-flight 时已 disabled。未用 advisory lock/partial unique index 是为兼容 sqlite 单测且避免 schema 变更。
- **analysisVersion 取法**：server 入队时按「最新成功 code_analysis 的 completed_at」算并写进 Options；worker 优先读 Options，
  缺失才回退查询。两端的版本查询都**显式过滤 job_type=code_analysis**，规避了旧 buildProjectVersion 不过滤类型、
  可能把后置 job 的 completed_at 误当图谱版本的隐患（旧路径未触及，未改 buildProjectVersion 以免影响其它端点）。
- **go worker 路由**：已确认部署有 LANGUAGE=go worker，且每个 language worker 都注入 layoutPrecomputer，
  language Dequeue 不看 priority、只按 created_at FIFO。layout_rebuild 与 go 项目的 code_analysis 共用 go 队列，
  极端高频重建可能略微延后 go code_analysis（重建有 5min 超时上限、属手动低频），可接受；如需隔离可后续给 layout 专设 worker。
- **缓存失效**：layout_rebuild 成功后保留 NotifyJobCompleted → server 端 JobCompletedChannel 监听器失效项目缓存，
  等价替代旧进程内 InvalidateProjectCaches。

## 7. 留给 Fable 的 live 验收指引

1. 隔离/主栈起 server + 至少一个 LANGUAGE=go worker（镜像需含 R1 的 node+ELK CLI）。
2. 选一个已成功跑过 code_analysis 的项目，打开 `/codesets/[id]`，点产物状态里「知识图谱」格子的重建按钮。
3. 期望：按钮 POST `/projects/{id}/graph/layout/rebuild` 返回 **202 {"status":"started"}**；
   DB `jobs` 表出现一条 `job_type=layout_rebuild, language=go, status=pending`，options 内有 analysis_version。
4. 期望：知识图谱格子立刻变 **「生成中/generating」**，前端自动每 5s 轮询；worker 日志出现 "layout_rebuild completed"；
   job 转 success 后格子回落 success、轮询停止。
5. 反例：连点两次 → 第二次返回 **already_running**（不产生第二条 job）；无成功分析的项目 → **409**。
6. server 容器日志**不应**出现任何 node/ELK 子进程相关错误（server 不再跑 node）。
