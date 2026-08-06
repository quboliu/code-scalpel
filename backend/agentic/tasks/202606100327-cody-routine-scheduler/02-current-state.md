# 02 现状分析

> 基于代码实测（subagent 运行级探查 + 直接读源码），非推演。file:line 为实证锚点。

## 1. 调度 / 任务执行现状

- **无调度器**：全站定时只有写死的 `time.NewTicker`（graph 预热、profilecard 轮询、space-backfill）。**无用户级定时原语**。
- **jobs 队列 = 即时执行器**：`internal/models/job.go:42` `Job{ProjectID,Status,JobType,Priority,Language,Options(JSON)}`；**无 `run_at`/`next_run` 字段**。`pkg/queue/postgres_queue.go` `Dequeue(ctx, language)` SKIP LOCKED 拉取。`pkg/api/job/service.go:71 Create(...)` 入队 + `NotifyJobReady`。
- **JobType 现仅 2 类**：`code_analysis` / `diagramset_index`（`job.go:28-31`）。
- **worker 按 mode+language 分派**：`cmd/worker/main.go:58 mode := cfg.Worker.NormalizedMode()`；mode ∈ {analysis(默认)、generation、space-backfill}。新增定时 ticker → 新 mode；handler 执行 → 新 JobType + 新 mode（或并入 analysis worker 的 dequeue）。

## 2. Agent 执行现状（ADR 0016 统一 Harness）

- **headless 跑 agent 已有活体**：`pkg/api/profilecard/service.go:273` 无 SSE、服务端触发跑 agent。入口 `pkg/agent/engine.go:263 RunSkill(ctx, projectID, userID, skill, inputJSON, options)` → `executeFreeForm`（engine.go:929）→ `loop.RunFreeForm(ctx, sessionID, projectID, query, options)`（loop.go:621）→ 自动选 native tool_use / planner。
- **options 关键键**：`user_id`（服务端注入，绝不 LLM 供）、`conversation_id`、`surface`、`entity_id`、`skill_slug`、`trigger`。
- **会话 scope = {surface, entity_id, user}**：`internal/models/conversation.go:28 Surface string` + `EntityID *uuid.UUID`。现有 surface：`global`(Cody)、`cody`(兜底)、`draw`、`ask`、`qa`。**新增 `routine` surface + entity=routine_id 即隔离**。surface 注入点 `loop.go:619-625`，默认 `cody`。
- **会话存储**：`pkg/agent/conversation_store.go:37 GetOrCreateConversation(surface,entityID,userID)` / `:72 GetOrCreateConversationByID(convID,...)`；`:150 AppendMessage(convID,role,content,parentID,isSidechain,agentID)` 全轨迹保 tool_use↔tool_result 配对。

## 3. Agent 工具注册现状

- **Tool 接口**：`pkg/agent/tool.go:13`——`Name/Description/Parameters/IsReadOnly/IsConcurrencySafe/Category/Validate/Execute`。`ToolParam{Name,Type,Required,Description,Enum}`。`ToolCategoryPlatform` 适配例程工具。
- **注册**：`pkg/agent/registry.go:26 Register/MustRegister`。分组注册 `RegisterGraphTools`/`RegisterGenerationTools`/`RegisterPlatformTools`（`tools/register_platform.go:19`）/`RegisterDrawTools`。wiring 在 `router.go:842-929`。
- **可抄范本**：`tools/use_skill.go`（只读 platform 工具）、`request_page_action`。
- **关键约束（ADR 0017 决策五）**：例程 Run 的 toolset **不得含** `create/update/delete_routine`——只有交互 Cody 注入这些（防自我复制）。需要按 surface 区分注入的 registry 子集。

## 4. 监控 API 现状（observability）

- `pkg/api/observability/handler.go:12`：`GetSummary/GetOverview/GetAgent/GetProfileCards`，路由 `/observability/{overview,summary,agent,profile-cards}`（router.go:655 注册，含 0.2 req/s 限流）。
- `service.go` 聚合 5 源：jobs(`:719`)、generation_runs(`:642`)、agent_sessions(`:344`)、profile-card jobs(`:265`)、active sessions(前端 `/agent/sessions/active`)。
- **新增第 6 源 routine**：加 `collectRoutineData` + DTO `RoutineSection/RoutineBrief/ObservedRoutineRun`，并进 `GetSummary/GetOverview`，加 `GET /observability/routines`。

## 5. 监控 UI 现状

- **两个 hub**：`/tack`（能力家底：Tools/Skills/**Workflows**=流程式 skill 展示/Memory/LLM）、`/tasks`（运行时监控：概览/All/Agent/Services）。「监控任务那里」= `/tasks`。
- `tasks/layout.tsx:16` tabs 数组（加 `/tasks/routines`）；`tasks/all/page.tsx` 用 `useUnifiedTasks` + `TaskFilterState{kinds,status,language,query}`。
- `lib/tasks/useUnifiedTasks.ts:44` `useQueries` 拉 4 端点 + 前端 QA store，`:84-241` 归一化成 `UnifiedTask[]`。
- `lib/tasks/types.ts:4 TaskKind`（加 `routine`）；`api.ts:2483 observability.{get,getSummary,getAgent,getProfileCards}`（加 `getRoutines` + routine CRUD）。

## 6. 迁移机制

- 混合：`scripts/migrations/NNN_*.{up,down}.sql` + `cmd/server/main.go:120 db.AutoMigrate(...)`（40+ models 列表）。新模型两处都登记。

## 7. 资产/鉴权复用

- owner+visibility+fork 见 ADR 0013；`access.VisibleScope("table", userID, VisibilityPublic)`（service.go 已大量用）直接复用做 owner-scoped 数据访问，天然挡 IDOR。

## 8. 已知坑

- jobs 队列按 language dequeue 而非 JobType——新 handler worker 需自带按 JobType 过滤的 dequeue，或独立 mode。
- worker 跑 compose 会因固定 container_name + 相对 .data 卷误伤主栈（见 [[feedback_codex_no_live_stack]]）——验证走隔离栈。
- `surface` 是字符串非枚举，新增 `routine` 不破坏现有；但要审计所有按 surface 分流处。
