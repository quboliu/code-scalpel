# 现状分析

## 文档信息

- Task ID: 202605221001-profile-card-generation-recovery
- 日期: 2026-05-22

## 当前功能实现位置

- 自动触发入口: `pkg/api/router.go`
  - `StartBackgroundTasks`
  - `subscribeProfileCardGeneration`
  - `triggerProfileCardGeneration`
  - `markProfileGenerating`
- Agent 生成执行: `pkg/agent/engine.go`
  - `RunSkill`
  - `executeCardStrategy`
- Profile Card 持久化和失败标记: `pkg/agent/space_profile.go`
  - `persistProjectProfileCard`
  - `markProjectProfileCardFailed`
- Space 查询 API: `pkg/api/space/handler.go`、`pkg/api/space/service.go`
  - `GET /projects/:id/space/profile-card`
  - `GET /projects/:id/space/profile-card/status`
  - `GET /projects/:id/space/tree`
- 前端项目详情页: `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- 前端 API 客户端: `web/app/src/lib/api.ts`

## 当前调用链

1. Worker 完成代码分析 job。
2. API 侧监听 `JobCompletedChannel`。
3. `triggerProfileCardGeneration` 查找最新成功 job 和 `project_profile_card` skill。
4. 对 `zh` 和 `en` 分别创建 `project_space_profile_jobs`。
5. 调用 `agentEngine.RunSkill` 创建 Agent session。
6. `executeCardStrategy` 执行四个工具步骤。
7. `Synthesizer.Synthesize` 调用 LLM 生成 Markdown。
8. 成功后 `persistProjectProfileCard` 写入 `project_space_items` 和 `project_space_revisions`。
9. 前端从 `space/profile-card` 或 `space/tree` 读取文件。

## 当前现场证据

- 目标项目: `d90cc154-53cc-4693-809b-94d201f26af0`
- 最新成功分析 job: `c91b4259-53f5-47f9-8b59-45a7aa3514e9`
- 分析完成时间: `2026-05-22 13:46:03 UTC`
- `codescalpel-server` 当前容器启动时间: `2026-05-22 13:46:41 UTC`
- 两条 Profile Card Agent session 创建时间:
  - `9dbcbde5-2ba3-4eff-8dc2-ac81d70f75dc`，中文，`running`
  - `4e6d0f0a-fc42-4046-b376-1ab0967ea046`，英文，`running`
- 两条 session 的 `updated_at` 都停留在 `2026-05-22 13:46:03 UTC`。
- `project_space_items` 对该项目为 0 行。
- `space/profile-card` 返回 `found: false`。
- `space/tree` 返回 `total_files: 0`。

## 已知问题

### 问题 1: 内存生成任务无法跨 API 进程重启恢复

`RunSkill` 会创建数据库 session，但真正执行是 `go e.executeCardStrategy(...)` 的内存 goroutine。API 进程重启时，goroutine 被杀掉，数据库里的 session/job 仍保持 `running/processing`，没有任何启动恢复逻辑接管。

当前现场正好符合这个模式：Profile Card session 在 `13:46:03 UTC` 启动，server 在 `13:46:41 UTC` 重启，之后 session 不再更新。

### 问题 2: 幂等键阻止同一源码版本自动重试

`project_space_profile_jobs.idempotency_key` 使用：

```text
<project_id>:<source_job_id>:<locale>
```

同一个项目、同一个分析 job、同一种语言只能有一行。旧行卡在 `processing` 后，当前 `triggerProfileCardGeneration` 使用 `ON CONFLICT DO NOTHING`，再次触发会直接跳过，无法自动修复。

### 问题 3: 持久化失败不会把 Profile Card 标失败

`executeCardStrategy` 里在 LLM 合成成功后先把 `finalStatus` 设置为 `success`，再调用 `persistProjectProfileCard`。如果持久化失败，只记录日志，defer 中的 `markProjectProfileCardFailed` 不会执行，Profile Card job 可能继续卡住。

### 问题 4: 项目详情页没有兜底操作入口

`web/app/src/app/(dashboard)/codesets/[id]/page.tsx` 目前只有在 `profileCard.found` 且有内容时才显示 Profile Card 区块。缺失、生成中或失败时，页面没有按钮、没有状态解释，也没有重试入口。

### 问题 5: 状态接口缺少足够的前端判断信息

`SpaceProfileStatus` 暴露了状态和错误信息，但没有 `updated_at` 或任务是否陈旧的明确字段。前端无法判断 `generating` 是正常进行中还是已经卡死。

### 问题 6: `/tasks` 没有 Profile Card 任务视图

当前 `/tasks` 任务中心已经存在 overview、active、jobs、generation、agent、services 分页，后端由 `/observability/summary`、`/observability/overview`、`/observability/agent` 提供数据。但 Profile Card 生成任务没有独立的任务中心视图：

- `/tasks/active` 只合并前端 store task 和后端 active agent sessions。
- `/tasks/agent` 能看到 `project_profile_card` session，但看不到对应的 `project_space_profile_jobs`、语言、幂等键、是否陈旧、是否已经写入 Space。
- `/tasks` overview 没有 Profile Card 生成卡片。
- 没有直接列出陈旧 Profile Card job 的页面。

如果只在 codeset 页面显示按钮，运维人员无法从任务中心快速发现“哪些项目的 Profile Card 卡住了”。

## 相关数据表

- `jobs`: 代码分析任务状态和源码 commit hash。
- `agent_sessions`: Agent 会话状态。
- `agent_steps`: Agent 工具步骤记录。
- `project_space_profile_jobs`: Profile Card 生成任务幂等和状态。
- `project_space_profile_groups`: 中英文 Profile Card 文件关联和总体状态。
- `project_space_items`: Space 文件元数据。
- `project_space_revisions`: Space 文件内容版本。

## 现有 `/tasks` 结构

- `web/app/src/app/(dashboard)/tasks/page.tsx`: 任务中心概览卡片。
- `web/app/src/app/(dashboard)/tasks/active/page.tsx`: 进行中任务。
- `web/app/src/app/(dashboard)/tasks/jobs/page.tsx`: 代码分析 jobs。
- `web/app/src/app/(dashboard)/tasks/generation/page.tsx`: generation runs。
- `web/app/src/app/(dashboard)/tasks/agent/page.tsx`: Agent sessions。
- `web/app/src/app/(dashboard)/tasks/services/page.tsx`: 服务健康和指标。
- `pkg/api/observability/*`: 后端聚合任务中心数据。

Profile Card 最适合新增独立 `/tasks/profile-cards` 分页，同时把核心统计汇总进 `/tasks` overview 和 `/tasks/active`。

## 可能受影响的上下游

- 上游: 代码分析 worker、job completed 通知、LLM provider 配置。
- 下游: 项目详情页、Space 页面、Overview 中的 Profile Card 卡片、Observability 中的 Agent 状态统计。

## 诊断假设排序

1. API 进程重启杀掉内存 goroutine，数据库状态没有恢复。现场证据已强支持。
2. LLM synthesis 卡住且没有按 timeout 返回。当前 HTTP client 和 context 逻辑应能超时，但仍需保留失败闭环。
3. Profile Card 持久化失败后没有标失败。代码证据存在，需要一并修复。
4. LLM provider 配置缺失。若缺失，Agent 引擎通常不会注册或会快速失败；不是当前现场主因，但手动触发 API 应明确返回不可用。

## 当前结论

必须把 Profile Card 生成从“只靠内存 goroutine 的乐观流程”补成“数据库状态可恢复、可重试、可人工触发、可观测”的流程。仅增加前端按钮不能永久修复；仅修复后端恢复而不进入 `/tasks`，运维仍无法批量发现和定位卡住任务。
