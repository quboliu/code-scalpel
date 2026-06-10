---
status: proposed
date: 2026-06-10
---

# 定时例程（Routine）的执行与安全模型——多租户下的无人值守自动化

起因：要给 Cody 加一项能力——**用户与 Cody 对话即可添加自定义定时任务**（「每天给我所有文档排序/打标签」「持续迭代每个仓库的 profile-card」…），并在 `/tasks` 监控页看到这些任务的来源与详细运行情况。本仓现状无任何调度器（只有写死的 `time.NewTicker`），`jobs` 队列是「马上做」的即时执行器（按 `JobType` 分派、无 `run_at`），observability 的「Common Workflows」只是被动挖掘的工具序列统计。经 /grill-with-docs 九问 + 对标 [nousresearch/hermes-agent](https://github.com/nousresearch/hermes-agent) 的 cron 实现（`cron/jobs.py` `cron/scheduler.py` `tools/cronjob_tools.py`），决定按下述模型落地。承接 ADR 0013（统一资产模型 owner+visibility+fork）、0015（对话 Composer registry）、0016（统一 Agent Harness）。

> 本 ADR 记录三条「难逆 + 反直觉 + 真权衡」的核心决策（一、三、五），其余六条决策为完整记录附后。术语（例程 Routine / 运行 Run / 来源 Origin）见 `CONTEXT.md`「定时例程」一簇。

## 核心决策

### 一、单元 = 扁平自包含，非「定义层+绑定层」（grill Q1）
一条 **Routine** 记录即全部：跑什么（agentic `prompt`+`skills` 或 handler+params）+ 何时跑（cron/interval/once + repeat）+ 参数 + owner + origin + 状态。**「预制」例程 = 系统账户 seed 的几条同构记录，复用靠 fork**（套 ADR 0013），不单立一张「定义注册表」。**被拒（两层：定义 + 绑定）**：当「同一能力被多人多套参数复用」成为核心场景时才值，眼下每条都是为具体意图现做的（尤其 Cody 自由生成的 agentic prompt），扁平最顺、与资产模型直接咬合。**这是 grill 中明确可在后续升级的决策**（出现强复用需求再切两层）。

### 三、内核执行 = agentic（走 Harness）+ handler（平台预制确定性逻辑）；**用户任意脚本延后**（grill Q3）
Routine 的「内核」两种形态，共用同表/同调度器/同监控，按 `kind` 分流：
- **agentic**：`prompt`+`skills` → 统一 Harness（ADR 0016），到点 headless 拉起隔离 session（**复刻 `pkg/api/profilecard/` 已验证的「无人值守跑 agent」路径**，只把触发器从「job 成功」换成「到点」）。
- **handler**：**平台作者用 Go 预写的确定性 handler**，用户/Cody **只能挑一个 + 按其 param schema 填参**，不能现编代码；安全边界与现有 `code_analysis` job handler 同级。

**被拒（C：沙箱执行用户任意脚本）**——这是与参照实现 Hermes 的**关键背离，也是本 ADR 最反直觉的一点**：Hermes 是**单机单用户**，跑 `~/.hermes/scripts/` 下任意 bash/python 无所谓（是你自己机器上你自己的代码）；Code Scalpel 是**多租户服务器**，允许用户（或 Cody 替用户）注册任意脚本到点在后端执行 = **直接把 RCE 当功能卖**（任意用户在后端执行任意代码、读他人数据、提权）。故规则类**收敛为平台预制 handler 注册表**，「Cody 注册全新工作流」的自由度主要落在 agentic 那条（自由文本 prompt，跑在 toolset 受限的沙箱化 Harness 里）。真沙箱（gVisor/firecracker 跑用户代码）作为 **C 档后续规划，不排除，但 v1 不做**——与「磁盘稀缺、不复杂化」基调一致。

### 五、无人值守执行的安全边界（grill Q5，P 级命门）
agentic 例程 = **自动批准 + 无人值守 + 烧 LLM token**，屏幕前没人点「批准」，每个有副作用的 tool 调用都是自动放行。故：
- **会话身份**：每次 Run = 全新隔离 session（无历史上下文），scope 用**新 surface `routine` + entity=routine_id**，与用户跟 Cody 的交互对话彻底分开（不污染聊天记录、不被上下文窗口带跑）。
- **执行身份 = owner**：以 Routine owner 身份跑，所有资源访问**复用 `access.VisibleScope`**——只能碰 owner 自己的 + public 资源。**Cody 不可能替你建一条去读别人私有数据的例程（天然挡 IDOR，与本分支收口的鉴权防线同源）。**
- **副作用策略 = A 档**：允许「读/分析自己资产 + 生成产物**写进自己 Bucket/space** + 站内通知」；**禁止删除 / 发布到 Market / fork-转让 / 外呼（webhook/邮件）**——这些需显式逐项授权，v1 不开。**被拒（B：全权等同用户手动）**：一个被注入或写错的 prompt 在自动批准下可删库/乱发布，风险不可接受。**被拒（C：纯只读）**：砍掉「迭代 profile-card / 打标签」等需写产物的核心用例。
- **防自我复制**（照搬 Hermes 硬约束）：例程 Run 的 toolset **不含例程管理类 tool**（`create_routine`/`update_routine`…）与交互类（clarify）——否则一条例程能造例程=无限繁殖、无人值守卡等输入=挂死。管理工具**只存在于交互 Cody**（见决策六）。

## 其余决策（完整记录）

- **二、术语（Q2）**：单元=**例程 Routine** / 一次触发=**运行 Run**（落 `agent_session` 或 job，显示在 `/tasks`，新增 `TaskKind=routine`）/ 谁创建=**来源 Origin**（`system`·`user`·`cody`）。**不沿用 workflow**——该词在 `/tack/workflows`（流程式 skill 展示）与 observability（Common Workflows 序列统计）已双占，均指「步骤序列」，语义层级也不对（例程是「定时+归属外壳」，不是步骤序列）。
- **四、调度（Q4）**：新 `routines` 表存 `next_run_at`；新调度 ticker（worker mode）用 **Postgres `FOR UPDATE SKIP LOCKED`**（多实例安全，等价 Hermes 文件锁的 DB 版）扫到点的→建 Run→派活（agentic=headless session / handler=往 `jobs` 队列 INSERT）→advance。**jobs 队列保持「马上做」不变**。加 `robfig/cron/v3`，支持 cron/interval/once。策略：**循环类不补跑**（只算下一未来点，避免重启雪崩）/ 一次性 grace 窗内补跑 / **重叠跳过**（不堆叠同 routine 并发）/ 按 routine 时区算。
- **六、Cody 编排（Q6）**：**草案→显式确认→arm**（Cody 把对话意图组装成结构化例程草案卡——含 NL「每天早上九点」解析成的 cron+时区，用户核对点确认才落库 enabled；呼应 ADR 0015 arm-the-turn）。**被拒（直接创建开跑 / 一律建 paused 草稿）**。管理工具（`list/pause/resume/update/delete/trigger_now`）只在**交互 Cody**，不进 Run（与决策五防自我复制同源）。
- **七、监控/UI（Q7）**：`/tasks/routines` 新 tab（例程管理 + 用户手动建入口）；Run 汇入 `/tasks/all`；「**任务来源**」**双显双筛**——Origin 徽标（system/user/cody）+ 来源例程名（可点回）。Run 详情复用现有 agent 轨迹视图（`/tasks/agent`、`codesets/[id]/runs/[runId]`）；Routine 详情含 schedule/下次触发倒计时/连续成败计数/历次 Run。Hermes 的 `deliver` → v1 = 站内通知 + 结果存 Run 详情，外呼延后。**现有烂 UI 授权重构（守「重构不丢功能、对等才 cutover」铁律）**。
- **八、配额/成本/熔断（Q8，P 级兜底）**：agentic 最小间隔 ≥1h / handler ≥5min；每用户活跃例程 ≤20；单 Run token+墙钟+无活动超时上限；**连续失败 3 次→自动 paused + 通知 owner**（断路器）；Run 走低优先级不挤占交互/分析 job；每用户月度无人值守花费软上限（v1 记账+告警，不硬切）。Hermes 教训：一次 cron 跑出意外账单 → 贵 toolset 默认 off。
- **九、归属/可见性（Q9，v1 克制）**：用户自建例程默认 **private**；**预制例程 system 持有、public、可 fork**（fork→你的 private 副本、按你身份跑）；用户→用户 Market 发布**延后**（属 ADR 0013 分期后续切片）。例程从第一天即挂 `{owner, visibility}`，不堵未来。

## Consequences

- 这是 **P 级改动**（鉴权 / 生产无人值守执行 / 调度基建）。实施须另起 `agentic/tasks/<task-id>/` 走 01–05 全流程 + 高风险附加（风险评估/回滚/灰度/监控观察点）。
- v1 留给方案文档的实现级开口：首批 ship 哪几个预制 handler（候选：新提交扫描出报告 / 文档打标签排序 / profile-card 持续进化）。
- 调度层与 jobs 即时队列**职责分离**（routines 表管「何时」、jobs 队列管「马上做」）是本设计的稳定支点——后续即使升级两层模型或开 C 档沙箱，这条边界不变。
