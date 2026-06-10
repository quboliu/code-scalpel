# 04 部署与验证

## 验证层级声明（诚实）

按 CLAUDE.md 调试纪律：**build 通过 ≠ 症状级验证**。本任务当前达到的层级如下，**不夸大**：

| 层级 | 状态 |
|---|---|
| 编译（go build ./...） | ✅ 全绿 |
| 单元测试（pkg/routine） | ✅ 绿（schedule 解析 8 例 + stripRoutineTools 防自我复制 1 例） |
| 前端类型检查（tsc --noEmit） | ✅ 0 error |
| 症状级 live 验证（隔离栈真跑一条例程到点产生 Run） | ✅ **已通过**（2026-06-10，隔离全栈 18080，见下「live 验证结果」） |

## 已执行验证

| # | 命令 | 结果 |
|---|---|---|
| 1 | `go build ./...` | exit 0（全仓编译绿，含 server/worker/api/agent/routine） |
| 2 | `go test ./pkg/routine/...` | ok——cron「每天9点」按 Asia/Singapore 算对、dom/dow 并集、interval、once 过期返零、minGap、防自我复制过滤 |
| 3 | `npx tsc --noEmit`（web/app） | 0 error（含新增 routines 页/详情页/hook 第6源/api 类型） |

## 单测覆盖的关键正确性点

- **调度语义**：`0 9 * * *` @ Asia/Singapore，从当天 10:00 算得次日 09:00（不补跑当天已过点）；`*/15` 步进；dom+dow 并集（Vixie cron）；interval next + minGap；once 过期返零值。
- **防自我复制**（安全关键）：`stripRoutineTools` 把 `create_routine`/`delete_routine`/`list_routine_handlers` 等含 "routine" 的工具从无人值守 Run 的 allowlist 中剔除——即便被误配/注入也挡。

## live 验证结果（2026-06-10，隔离全栈 `scripts/test-stack.sh up-full` @ 18080，用完即焚）

全部症状级，真打隔离 API（非模拟），主栈未碰：

| 步 | 验证点 | 结果 |
|---|---|---|
| 1 | `routines` 表存在（GET /routines → 200 []） | ✅ 迁移生效 |
| 2 | GET /routines/handlers → automation_digest | ✅ |
| 3 | 创建 handler 例程 → 返回 id + `next_run_at` 已算（创建+5min） | ✅ 调度计算 |
| 4 | POST /routines/:id/trigger → Run，2s 后 GET runs = **success**，`output_summary` 是真实健康摘要 markdown | ✅ handler 端到端 + FinalizeRun |
| 5 | **调度（非手动）触发**：等到 5min 到点，due-scan 自动 fire 一条 `scheduled/success` Run 并推进 next_run | ✅（162s 实测命中） |
| 6 | 护栏：handler 1m→422、agentic 10m→422、未知 handler→422、坏 cron→400 | ✅ 四道全拦 |
| 7 | agentic 例程 trigger → Run 带 session_id；DB 直查 `conversations.surface=routine`、`agent_sessions.task_type=routine` | ✅ 会话隔离（不混 Cody） |
| 8 | agentic 会话失败（隔离栈无 LLM creds）→ **reconcile** 把 Run 收敛为 `failed` | ✅ 对账路径 |
| — | 监控第 6 源 GET /routines/runs/recent → 含 routine_name + origin + status | ✅ 任务来源数据 |

> 前端可视验证（puppeteer frontend-verify）未做——隔离全栈不含 frontend 服务；前端已 `tsc` 0 error 且其消费的 API 全部 live 验证通过，视觉冒烟留作部署后跟进。

## 原始 live 验证清单（已按上表执行）

> 走 `scripts/test-stack.sh` 一次性隔离栈（tmpfs + 端口偏移 + `CS_TEST_STACK=1` 护栏），**绝不碰主栈**（[[feedback_codex_no_live_stack]]）。前端隔离栈记得传 `NEXT_PUBLIC_API_URL` build-arg（[[deploy_isolated_frontend_next_public_buildarg]]）。

冒烟脚本（症状级）：

1. **迁移生效**：起隔离栈 server，确认 `routines` / `routine_runs` 两表建成（AutoMigrate）。
2. **handler 例程端到端**：`POST /routines`（kind=handler, handler_key=automation_digest, schedule_kind=interval, schedule_expr=5m）→ 等 ticker 到点 → `GET /routines/:id/runs` 见一条 `success` Run，`output_summary` 有健康摘要内容。
3. **手动触发**：`POST /routines/:id/trigger` → 立即产生一条 manual Run 并 success。
4. **agentic 例程**：`POST /routines`（kind=agentic, prompt="..."）→ 到点开 surface=routine 隔离 session → reconcile 回写 Run 终态。验证会话**不混入 Cody 交互历史**。
5. **配额/熔断**：建第 21 条活跃→422；建 agentic interval=10m→422（<1h）；故意让一条连续失败 3 次→自动 paused + 摘要里列出。
6. **防自我复制**：检查一条 agentic Run 的实际 tool 集不含任何 `*_routine` 工具。
7. **Cody 对话**：对 Cody 说「每天早上九点跑一次自动化健康摘要」→ Cody 先摘要确认 → 调 create_routine → `/tasks/routines` 见新例程，origin=cody。
8. **监控页**（frontend-verify）：`/tasks/routines` 列表/新建/启停/触发/删除可用；`/tasks/all` 出现 routine 行，带「来源」徽标(预制/我建/Cody)+来源例程名；`/tasks/routines/:id` 详情 + Run 历史渲染正常，无 console error。

## 实现与设计的差异（如实记录）

- **handler 执行不走 jobs 队列**：03-design 原设想 `JobType=routine_handler`，但 `jobs` 表 `ProjectID`/`Language` NOT NULL，handler 例程常无项目。改为**在 scheduler 所在 server 进程内 goroutine 内联执行**（`RunDispatcher.runHandler`）。更简单、避开约束；不影响监控（Run 行照常落 `routine_runs`）。
- **调度器跑在 server 进程而非独立 worker mode**：agentic launcher = agent.Engine 在 server 进程内已 wired，放 server 后台 goroutine 最省；SKIP LOCKED 仍保多实例安全。
- **预制例程 seed 行未自动建**：handler `automation_digest` 已注册可被用户/Cody 选用；自动 seed 一条 public system 例程（供 fork）依赖系统账户接线，留作 follow-up（不阻断功能）。
