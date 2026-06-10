# 03 方案设计

> 决策依据 = ADR 0017（grill 九问）。本文给可实施的表结构、调用路径、切片与高风险附加。

## 1. 数据模型

### `routines` 表（`internal/models/routine.go`）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid PK | |
| user_id | uuid not null index | owner |
| name | string(255) | |
| description | text | |
| origin | string(16) index | `system` / `user` / `cody` |
| visibility | string(16) default `private` | `private` / `public`（预制=public+系统账户） |
| forked_from | *uuid | fork 血缘（ADR 0013） |
| kind | string(16) | `agentic` / `handler` |
| prompt | text | agentic 用 |
| skills | text(JSON) | agentic skill slug 列表 |
| handler_key | string(64) | handler 用，指向 handler 注册表 |
| params | text(JSON) | handler 入参 / agentic 附加 |
| enabled_toolsets | text(JSON) | Run toolset 限制（不含例程管理工具） |
| side_effect_level | string(8) default `A` | v1 固定 A |
| project_id | *uuid | 可选作用域项目 |
| schedule_kind | string(8) | `cron` / `interval` / `once` |
| schedule_expr | string(100) | cron 表达式 / interval 串 / RFC3339 |
| timezone | string(64) | IANA TZ，默认 user TZ |
| repeat_times | *int | null=永远 |
| repeat_done | int default 0 | |
| state | string(16) index | `enabled` / `paused` / `completed` |
| next_run_at | *timestamptz index | 调度扫描键 |
| last_run_at | *timestamptz | |
| consecutive_failures | int default 0 | 熔断计数 |
| created_at / updated_at | | |

### `routine_runs` 表（`internal/models/routine_run.go`）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid PK | |
| routine_id | uuid not null index | |
| user_id | uuid not null index | 冗余 owner，便于监控查询 |
| trigger | string(16) | `scheduled` / `manual` |
| status | string(16) index | `pending`/`running`/`success`/`failed`/`skipped`/`timeout` |
| session_id | *uuid | agentic → agent_session |
| job_id | *uuid | handler → jobs 行 |
| started_at / completed_at | *timestamptz | |
| duration_ms | int | |
| error_message | text | |
| output_summary | text | 结果摘要（监控展示） |
| created_at | | |

两表进 `cmd/server/main.go:120 AutoMigrate` + `scripts/migrations/NNN_create_routines.{up,down}.sql`。

## 2. 调度（scheduler ticker）

- 新 worker mode `routine-scheduler`（`cmd/worker/main.go` 加分支）。也可由 server 内后台 goroutine 兜底（单实例）；生产用 worker mode。
- ticker 每 30s：
  ```sql
  SELECT * FROM routines
  WHERE state='enabled' AND next_run_at <= now()
  ORDER BY next_run_at FOR UPDATE SKIP LOCKED LIMIT N;
  ```
  对每条：① 若上次 Run 未完成 → 建 `skipped` Run（重叠跳过）；② 否则建 `pending` Run + 派活；③ 用 `robfig/cron/v3` + TZ 算 `next_run_at`（once→state=completed；repeat 递减）。**循环类不补跑**：next_run 始终算未来点。一次性 grace 窗（120s）内补、超窗 missed。
- cron 解析工具 `pkg/routine/schedule.go`（封装 robfig/cron + interval + once + TZ）。

## 3. 执行

- **agentic**：派活 = 调 `engine.RunSkill`（或等效 freeform 入口）options=`{user_id:owner, surface:"routine", entity_id:routine_id, conversation_id:newUUID(每 Run 隔离), trigger:"routine_scheduled", skill_slug?, toolset 限制}`。Run.status 随 session 终态更新（监听 session 完成或回调）。
- **handler**：派活 = 往 `jobs` INSERT `JobType=routine_handler`、Options=JSON{routine_id, run_id, handler_key, params}；新 worker mode `routine-handler` dequeue 执行注册表里的 handler（`pkg/routine/handlers/` 实现 `Handler` 接口：`Key() / Run(ctx, deps, params) (summary, error)`）。
- **副作用 A 档**：执行身份=owner；数据访问全过 `access.VisibleScope`；toolset 默认剔除 write-外呼类，仅留读 + 写自己地盘 + notify。
- **预算/超时**：单 Run token+墙钟+无活动超时（复用 contextmanager 预算 / engine option），超限终止标 timeout。

## 4. Cody 工具（`pkg/agent/tools/routine_tools.go`）

- `propose_routine`（组装草案，返回结构化草案给前端确认，不落库）/ `create_routine`（确认后落库 enabled，origin=cody）/ `list_routines` / `pause_routine` / `resume_routine` / `update_routine` / `delete_routine` / `trigger_routine_now`。
- 依赖接口 `RoutineProvider`（service 层），注册进 `RegisterPlatformTools` 的 `PlatformDeps.Routines`。
- **仅交互 Cody 注入这组**：在 router wiring 处按 surface 构造两套 registry——交互面含例程管理工具，Run 面（surface=routine）不含。最小实现：Run 走独立 registry 构造函数 `BuildRoutineRunRegistry()` 不注册例程工具。
- 校验：create/update 时校 min-interval（agentic≥1h/handler≥5min）、活跃数≤20、cron 合法、handler_key ∈ 注册表、params 合 schema。

## 5. API（`pkg/api/routine/`）

- `POST /routines`（手动建）/ `GET /routines`（我的列表）/ `GET /routines/:id` / `PATCH /routines/:id`（改/启停）/ `DELETE /routines/:id` / `POST /routines/:id/trigger` / `POST /routines/:id/fork` / `GET /routines/:id/runs` / `GET /routines/runs/:runId`。
- observability：`collectRoutineData` + `GET /observability/routines` + 并入 summary/overview。
- 全部 auth + owner-scoped；预制 public 可读可 fork。

## 6. 前端

- `types.ts`：`TaskKind` 加 `routine`；新增 `Routine`/`RoutineRun`/`RoutineOrigin` 类型。
- `api.ts`：`api.routines.{list,get,create,update,remove,trigger,fork,runs,run}` + `observability.getRoutines`。
- `useUnifiedTasks.ts`：加第 6 源（routine runs），归一化（meta 带 schedule、origin、来源例程名）。
- `tasks/layout.tsx`：加 `/tasks/routines` tab。
- `tasks/routines/page.tsx`：例程列表（建/停/改/删/立即触发/fork）+ KPI（活跃/即将触发/近期失败）。
- `tasks/routines/[id]/page.tsx`：Routine 详情（schedule+倒计时+连续成败+Run 历史）。
- `tasks/all`：行展示 Origin 徽标 + 来源例程列；筛选加 Origin 维度。
- Cody 草案卡：advisor 收到 `propose_routine` 工具结果 → 渲染确认卡 → 确认调 `create_routine`。
- 站内通知：Run 完成/失败 → 通知（复用现有 notification 通道，若无则最小新增）。
- **重构授权**：现有 `/tasks` KPI/列表做得糙的，重构但不丢功能、对等才 cutover。

## 7. 实施切片（垂直，逐片 build 验证 + commit）

- **S0 地基（冻结契约）**：models + 迁移 + `pkg/routine/schedule.go`（cron 解析）+ service 接口骨架 + Handler 接口。`go build` 绿。
- **S1 调度+执行**：scheduler ticker（SKIP LOCKED）+ agentic 派活 + handler worker + 1 个预制 handler（`profile_card_evolve` 或 `doc_tagging`）。隔离栈跑通到点产生 Run。
- **S2 API + 鉴权**：routine CRUD/fork/trigger/runs + observability 第 6 源。owner-scoped + 配额校验。
- **S3 Cody 工具**：propose/create/list/pause/.../trigger + Run 面 registry 隔离（防自我复制）。
- **S4 前端**：types/api/hook/routines 管理页+详情页/all 集成/草案卡/通知。frontend-verify 冒烟。
- **S5 配额+熔断+收尾**：min-interval/活跃上限/连失败熔断/预算超时 + 预制例程 seed + 文档闭环。

S1∥无强依赖部分可并行派 subagent（契约 S0 冻结后），主控 review+merge。

## 8. 高风险附加（P 级必备）

### 风险评估
- **无人值守自动批准误操作**（删/发布/外呼）：副作用 A 档从 toolset 层禁掉高危工具，非靠 prompt 自律。
- **成本失控**：min-interval + 活跃上限 + 单 Run 预算 + 月度软上限 + Run 低优先级。
- **自我复制**：Run registry 物理不含例程管理工具。
- **IDOR/越权**：owner 身份 + `access.VisibleScope` 全覆盖；Cody 不能替用户建跨 owner 例程。
- **重复执行**：SKIP LOCKED + 重叠跳过 + next_run 推进事务内完成。
- **调度雪崩**：循环类不补跑；ticker 限 LIMIT N + 低优先级队列。

### 回滚方案
- 切片独立、feature 行为受 `state`/开关控制。回滚 = 停 `routine-scheduler` worker mode（无 ticker 则无任何例程触发，存量 routines 静默）；前端 tab 隐藏；表保留不删（数据无损）。迁移 down SQL 仅在彻底废弃时执行。

### 灰度/分批
- 先内部账号（demo admin）开例程，跑通 1 agentic + 1 handler；活跃上限初设低值（如 5）观察成本后调到 20。预制例程先 seed 1 个。

### 监控观察点
- ticker 每轮扫描耗时 / 到点条数 / skipped 数；Run 成功率 / 平均时长 / token 花费；熔断触发次数；活跃例程数分布。复用现有 worker metrics server 暴露。
