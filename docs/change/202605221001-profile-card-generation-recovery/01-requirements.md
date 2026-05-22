# 需求分析

## 文档信息

- Task ID: 202605221001-profile-card-generation-recovery
- 日期: 2026-05-22
- 任务级别: P 级
- 级别原因: 本任务计划新增受认证保护的公开 API，并改动项目详情页的生成入口和状态展示。

## 需求背景

项目 `d90cc154-53cc-4693-809b-94d201f26af0` 的代码分析任务已经成功，但 `http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0/space` 中没有 `profile-card.md` 长文档。前置诊断显示：

- 最新分析任务已经成功完成。
- Profile Card 的中英文生成任务已经被创建。
- 两条 Agent 会话处于 `running`，两条 Profile Card job 处于 `processing`。
- Space 文件表没有任何 `profile-card.md` 或 `profile-card.en.md`。
- `codescalpel-server` 在生成任务启动后发生过重启，内存 goroutine 丢失后没有恢复或失败闭环。

因此，问题不是“还在正常生成中”，而是 Profile Card 生成链路缺少跨进程重启的恢复能力，也缺少用户可见的手动重试入口。

## 目标

- 永久修复 Profile Card 自动生成任务因 API 进程重启、超时或持久化失败而永久卡在 `generating/processing/running` 的问题。
- 在项目详情页 `http://192.168.67.3:3000/codesets/:id` 上增加手动触发或重试 Profile Card 生成的按钮，作为自动链路之外的兜底。
- 将 Profile Card 生成任务纳入 `http://192.168.67.3:3000/tasks` 任务中心，做到可检索、可定位、可判断是否陈旧、可跳转回项目处理。
- 修复当前项目 `d90cc154-53cc-4693-809b-94d201f26af0` 的卡住状态，使其可以重新生成 `profile-card.md`。
- 让页面能清楚展示 Profile Card 当前状态，而不是在未生成时完全没有入口。

## 非目标

- 本任务不重构整个 Agent 执行架构为独立持久化队列 worker。
- 本任务不改变代码分析 worker 的核心流程。
- 本任务不新增数据库表或破坏现有 Space 文件模型。
- 本任务不把 Profile Card 内容降级为静态模板生成；仍保持基于现有 `project_profile_card` skill 和 LLM 合成。

## 输入输出

### 输入

- 目标项目 ID。
- 最新成功分析 job。
- `project_profile_card` skill。
- 当前用户身份。
- 可选手动触发参数，例如 `force`。

### 输出

- `profile-card.md` 和 `profile-card.en.md` 写入 `project_space_items` 与 `project_space_revisions`。
- `project_space_profile_groups` 状态准确反映 `missing`、`generating`、`ready` 或 `failed`。
- `project_space_profile_jobs` 不再无限停留在陈旧 `processing`。
- 项目详情页展示 Profile Card 状态、内容入口和手动生成/重试按钮。
- `/tasks` 任务中心展示 Profile Card 生成概览、进行中任务、陈旧任务、最近任务、错误信息和项目跳转。

## 影响范围

- 后端 API 路由：Profile Card 自动触发、手动触发和状态返回。
- Agent 执行：Profile Card 成功、失败、持久化失败的闭环。
- 数据状态恢复：启动时处理陈旧 Profile Card job 和 Agent session。
- 前端项目详情页：Profile Card 区块、按钮和轮询策略。
- API 客户端封装：新增手动触发方法和响应类型。

## 约束条件

- 必须保留自动生成能力：分析成功后仍应自动触发 Profile Card。
- 手动按钮必须走同一套后端生成逻辑，不能绕过状态表直接写文件。
- 用户只能触发自己有权限访问的项目。
- 生成任务必须幂等，连续点击按钮不能产生不可控的重复任务。
- 任务失败必须落到数据库状态里，不能只写日志。
- Profile Card job 必须显式记录语言、Agent session、触发来源、当前阶段、开始时间、完成时间和最近错误，不能只靠 `idempotency_key` 字符串反推。
- 所有自动恢复、手动触发、跳过、失败、成功持久化事件必须有结构化日志和可查询状态。
- 本次设计先经过本机 `agy` 评审后再进入代码实施。
- 代码实施后也必须再次经过 `agy` 评审；评审意见需要落盘分析，合理意见必须修正，不合理意见需说明原因。

## 风险点

- 新增公开 API，需确保鉴权和项目归属校验正确。
- 强制重试如果不做幂等控制，可能启动多条并发 LLM 任务。
- 启动恢复如果自动重试过多，可能造成 LLM 调用浪费或把临时 provider 故障放大。
- 现有 `project_space_profile_jobs.idempotency_key` 是唯一键，重试必须复用旧行或调整幂等键策略。
- 当前 Profile Card job 没有直接存 `session_id`，需要通过项目、source job、语言和 session 状态关联恢复。

## 验收标准

- 当前卡住项目可以通过自动恢复或手动按钮重新进入生成流程。
- 服务重启后，旧的 `running/processing` Profile Card 状态不会永久卡住。
- LLM 合成失败、超时或持久化失败时，Profile Card group/job/session 都进入失败态并记录错误。
- 项目详情页能看到 Profile Card 状态和手动生成/重试按钮。
- `/tasks` 能看到 Profile Card 任务入口，至少包括统计卡、活动任务、陈旧任务、最近失败和最近成功。
- 重复点击手动按钮不会并发创建多条同源同语言的有效生成任务。
- 后端单元测试覆盖陈旧任务恢复、手动触发、幂等和失败闭环。
- 后端可观测接口覆盖 Profile Card job 列表、summary、stale 判断和最近事件字段。
- 前端构建通过，页面按钮和轮询行为可验证。

## 高风险改动附加要求

### 风险评估

新增 API 和状态恢复逻辑会改变用户可触发的生成行为，风险集中在鉴权、重复生成、错误状态误判和启动时自动恢复。

### 回滚方案

- 回滚新增 API 路由和前端按钮后，系统恢复到仅自动触发 Profile Card 的旧行为。
- 如恢复逻辑误伤，可通过回滚后端部署停止启动恢复。
- 已生成的 `profile-card.md` 属于 Space 普通版本文件，不需要回滚数据库结构。

### 灰度/分批发布建议

先在本地 Docker 环境验证当前卡住项目，再部署到目标环境。上线后优先观察 Profile Card job 状态分布，确认没有大量重复生成。

### 监控观察点

- `project_space_profile_jobs` 中 `pending/processing` 超过 `AGENT_MAX_TIMEOUT` 的数量。
- `agent_sessions` 中 `strategy='project_profile_card'` 且长期 `running` 的数量。
- Profile Card 手动触发 API 的 2xx/4xx/5xx 分布。
- Agent synthesis 失败日志和持久化失败日志。
