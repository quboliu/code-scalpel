# 01 需求分析

## 文档信息

- Task ID: 202606100327-cody-routine-scheduler
- 需求标题: Cody 定时例程（Routine）体系 + 任务监控
- 日期: 2026-06-10
- 负责人: utm
- 任务分级: **P 级**（鉴权 / 生产无人值守执行 / 调度基建）
- 关联: ADR 0017（执行与安全模型）、ADR 0013（资产模型）、ADR 0016（统一 Harness）、CONTEXT.md「定时例程」簇

## 1. 需求背景

### 1.1 业务背景

Cody 是全站 AI 智能体，目前只能即时响应对话。用户希望「**和 Cody 对话即可添加自定义定时任务**」——把重复性工作（定时给全局文档排序/打标签、持续迭代每个仓库的 profile-card 等）交给系统无人值守自动跑，并在监控页看到这些任务的来源与运行详情。

### 1.2 触发原因

仓库现状**无任何调度器**（只有写死的 `time.NewTicker`），`jobs` 队列是「马上做」的即时执行器（无 `run_at`）。要支撑「用户自定义定时」必须先建**任务体系（例程）+ 监控体系**。

### 1.3 当前痛点

- 无法定义任何用户级定时任务；profile-card 进化等只能写死被动触发。
- `/tasks` 监控页只读聚合 5 类既有任务，无「任务来源」维度、无定时任务这一类。

## 2. 目标与非目标

### 2.1 目标

- **例程（Routine）**：扁平自包含的可定时循环任务单元，owner-scoped，含 agentic / handler 两类内核。
- **调度体系**：`routines` 表 + SKIP LOCKED ticker，到点产生 Run，复用现有 Harness / jobs 队列执行。
- **Cody 编排**：对话 → 结构化草案 → 显式确认 → arm；并可对话查/停/改/删已有例程。
- **监控体系**：`/tasks/routines` 管理 tab + Run 汇入 `/tasks/all`（新 `TaskKind=routine`）+「任务来源」双显双筛（Origin + 来源例程）+ Run/Routine 详情。
- **安全与配额**：owner 身份、副作用 A 档、防自我复制、最小间隔/活跃上限/熔断/预算（ADR 0017 决策五、八）。
- 首批 ship 至少 1 个预制 handler + agentic 例程跑通端到端。

### 2.2 非目标（v1 不做）

- 用户任意脚本沙箱执行（ADR 0017 C 档，延后）。
- 用户→用户 Market 发布例程（延后）。
- 外部投递（邮件/webhook），v1 只站内通知。
- 定义层+绑定层两层模型（v1 扁平）。
- 多步 DAG 编排引擎（handler 链 `context_from` 式延后）。

## 3. 用户故事

- 作为用户，我希望**跟 Cody 说「每天早上九点给我所有文档按主题打标签并排序」**，Cody 给我一张草案卡核对后确认，从此每天自动跑，以便省去重复操作。
- 作为用户，我希望**从系统预制例程里 fork 一个「profile-card 持续进化」**改成我的周期，以便复用平台能力。
- 作为用户，我希望在 **UI 上手动新建/编辑/暂停/删除例程**（不一定走 Cody），以便精确控制。
- 作为用户，我希望**跟 Cody 说「把那条打标签的例程停掉」**，它就帮我暂停，以便对话式管理。
- 作为用户，我希望在 `/tasks` 看到**每条运行的来源（预制/我建/Cody 建 + 是哪条例程）**并能筛选，以便分清任务出处。
- 作为用户，我希望点开一次 Run 看到**完整工具轨迹 / 结果 / 失败原因**，点开一条例程看到 **下次触发倒计时 + 连续成败 + 历史**，以便监控健康度。
- 作为平台，我希望**无人值守例程只能读+写用户自己地盘、禁删除/发布/外呼**，且**例程不能造例程**，以便不被注入或写错的 prompt 删库/烧钱/自我繁殖。
- 作为平台，我希望**连续失败 3 次自动熔断暂停 + 活跃数/最小间隔/预算上限**，以便兜住成本与滥用。

## 4. 输入输出

- 输入：用户对话意图 / UI 表单 → 例程定义（kind, prompt|handler+params, schedule, skills, toolset, 副作用范围）。
- 输出：到点产生 Run（agentic→agent_session / handler→job）；产物写入 owner 地盘；站内通知；监控页可见。

## 5. 影响范围

- 后端：新 `internal/models/routine.go`+`routine_run.go`、新 worker mode（scheduler ticker）、新 JobType `routine_handler`、`pkg/agent/tools/` 新例程工具、observability 第 6 源、新 routine API、`access` 鉴权复用。
- 前端：`tasks/` 新 routines tab + 页面、`useUnifiedTasks` 第 6 源、`types.ts` 新 kind、`api.ts` 新端点、Cody 草案卡 UI。
- 迁移：AutoMigrate 注册 + `scripts/migrations/` SQL。

## 6. 约束

- 守 CLAUDE.md 铁律：根因解、不丢功能重构、真实数据验证、隔离栈用完即焚。
- 多租户：绝不执行用户任意代码（RCE）。
- 磁盘稀缺：不引入重运维组件（沙箱延后）。
- commit 中文、conventional 前缀英文。

## 7. 风险（详见 03 高风险附加 + ADR 0017）

- 无人值守自动批准 → 误删/烧钱：靠副作用 A 档 + 熔断 + 预算。
- 自我复制：靠 Run toolset 剔除例程管理工具。
- IDOR：靠 owner 身份 + `access.VisibleScope`。
- 调度重复执行：靠 SKIP LOCKED + 重叠跳过。

## 8. 验收标准

1. 能经 Cody 对话创建一条 agentic 例程（草案→确认→arm），到点自动跑出 Run、产物落库、站内通知。
2. 能 fork 一条系统预制 handler 例程并按自己周期跑通。
3. UI 能建/停/改/删例程；`/tasks/all` 出现 routine 类任务，带 Origin + 来源例程双筛；Run/Routine 详情可看。
4. 安全闸全部生效：Run 无例程管理工具；跨 owner 资源不可达；连失败 3 次熔断；活跃>20 拒建；agentic 间隔<1h 拒建。
5. 后端 `go build`/`go test` 绿；前端 lint/build 绿；live 冒烟（frontend-verify）通过。
