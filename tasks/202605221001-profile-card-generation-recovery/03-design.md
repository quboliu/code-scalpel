# 方案设计

## 文档信息

- Task ID: 202605221001-profile-card-generation-recovery
- 日期: 2026-05-22
- 设计状态: 已通过 `agy` 评审并采纳合理意见

## 候选方案对比

### 方案 A: 只加手动按钮，复用现有自动触发

优点是改动小。缺点是无法处理服务重启后旧幂等 job 卡住的问题，因为旧 `idempotency_key` 冲突会让再次触发被跳过。这个方案不是永久修复。

### 方案 B: 增加手动按钮，同时让触发逻辑支持陈旧任务判定和重试

优点是能解决当前项目，也能解决用户手动兜底问题。缺点是如果服务重启后用户不点按钮，仍可能停留在陈旧状态，自动链路不完整。

### 方案 C: 增加可恢复的 Profile Card 生成服务，自动恢复陈旧任务，并提供手动按钮

优点是同时解决自动链路、进程重启、持久化失败和人工兜底。缺点是改动范围最大，需要补后端单元测试和前端集成验证。

### 最终选择

选择方案 C。

理由：当前根因是进程重启后内存任务丢失，如果只做按钮，问题仍会在下一次部署或重启时复发。永久修复必须包含启动恢复和陈旧任务重试，按钮只是最后兜底。

## 总体设计

新增一个后端 Profile Card 生成协调层，统一处理自动触发、启动恢复和手动触发。该协调层负责：

- 校验项目和最新成功分析 job。
- 识别同一源码版本同一语言的现有 job。
- 判断 `pending/processing/running` 是否陈旧。
- 复用 `project_space_profile_jobs.idempotency_key` 做幂等。
- 对陈旧任务做失败闭环。
- 必要时重新调用 `agentEngine.RunSkill`。
- 返回可供前端展示的状态。
- 记录可观测字段和结构化日志，使任务中心可以直接展示每条 Profile Card job 的状态、阶段、语言、触发来源、关联 session、错误和陈旧判断。

前端在项目详情页增加一个始终可见的 Profile Card 区块：有内容时展示摘要和“重新生成”；没有内容时展示状态和“生成/重试”按钮。

`/tasks` 增加 Profile Card 任务可观测入口，展示 summary、active、stale、recent 和失败详情。

## 后端变更点

### 1. 抽出 Profile Card 生成协调服务

建议新增文件：

- `pkg/api/profilecard/service.go`
- `pkg/api/profilecard/dto.go`
- `pkg/api/profilecard/handler.go`

也可以放在 `pkg/api/space` 下，但独立 `profilecard` 包更清楚，因为它既写 Space，又调用 Agent，并不是纯 Space CRUD。

核心接口：

```go
type AgentRunner interface {
    RunSkill(ctx context.Context, projectID, userID uuid.UUID, skill *models.Skill, inputJSON string, options map[string]string) (uuid.UUID, error)
}

type TriggerOptions struct {
    Force     bool
    Manual    bool
    Languages []string
}

type TriggerResult struct {
    Status    SpaceProfileStatusResponse
    Triggered bool
    Sessions  []TriggeredProfileSession
    Message   string
}
```

服务方法：

- `Trigger(ctx, projectID, userID uuid.UUID, opts TriggerOptions) (*TriggerResult, error)`
- `TriggerAuto(ctx, projectID uuid.UUID) (*TriggerResult, error)`
- `RecoverStale(ctx context.Context) error`
- `FailStaleForProject(ctx context.Context, projectID uuid.UUID) error`

### 2. 手动触发 API

新增受认证路由：

```text
POST /api/v1/projects/:id/space/profile-card/regenerate
```

请求体：

```json
{
  "force": true
}
```

响应状态：

- `202 Accepted`: 已启动新生成，或已有非陈旧任务正在生成。
- `409 Conflict`: 项目还没有成功分析 job。
- `503 Service Unavailable`: Agent/LLM provider 当前不可用。
- `404 Not Found` 或 `403 Forbidden`: 项目不存在或用户无权限。

响应体：

```json
{
  "status": {
    "project_id": "...",
    "status": "generating",
    "translation_status": "missing",
    "latest_source_job_id": "..."
  },
  "triggered": true,
  "sessions": [
    {"language": "zh", "session_id": "...", "status": "started"},
    {"language": "en", "session_id": "...", "status": "started"}
  ],
  "message": "profile-card generation started"
}
```

手动触发必须校验 `project.owner_id == current_user_id`，不能复用自动触发的无用户路径。

### 3. 数据模型增强

为了让机制足够健壮且可观测，`project_space_profile_jobs` 需要从“幂等 outbox 行”增强为“可审计任务行”。建议新增可空字段：

```go
Locale          string     `gorm:"size:16;index" json:"locale,omitempty"`
SessionID       *uuid.UUID `gorm:"type:uuid;index" json:"session_id,omitempty"`
TriggerKind     string     `gorm:"size:32;index" json:"trigger_kind,omitempty"` // auto/manual/recovery
LastPhase       string     `gorm:"size:64;index" json:"last_phase,omitempty"`   // queued/tools/synthesizing/persisting/success/failed/skipped
StartedAt       *time.Time `gorm:"index" json:"started_at,omitempty"`
CompletedAt     *time.Time `gorm:"index" json:"completed_at,omitempty"`
LastHeartbeatAt *time.Time `gorm:"index" json:"last_heartbeat_at,omitempty"`
```

新增字段理由：

- `Locale`: 不再依赖解析 `idempotency_key` 才知道语言。
- `SessionID`: 可以直接从 Profile Card job 跳到 Agent session 和 steps，避免模糊关联。
- `TriggerKind`: 区分自动触发、用户手动触发和启动恢复重试。
- `LastPhase`: 让 `/tasks` 能显示卡在工具、合成、持久化还是已跳过。
- `StartedAt` / `CompletedAt`: 让耗时、SLA 和陈旧判断可直接计算。
- `LastHeartbeatAt`: 生成阶段的最近活跃时间，避免仅靠 `updated_at` 语义混乱。

迁移方式：

- 使用现有启动迁移机制新增列。
- 老数据列为空时，观测层回退到 `created_at/updated_at` 和 `idempotency_key` 推断。
- 新代码写入时必须完整填充这些字段。

### 4. 陈旧任务判定和恢复

陈旧阈值：

```text
staleAfter = AGENT_MAX_TIMEOUT + 1m
```

判定对象：

- `project_space_profile_jobs.status IN ('pending', 'processing')`
- `COALESCE(last_heartbeat_at, updated_at, started_at, created_at) < now - staleAfter`
- 如存在 `session_id`，关联 `agent_sessions.status IN ('pending', 'running')`
- 如老数据没有 `session_id`，回退到项目、source job、语言、strategy 的关联推断

恢复行为：

1. 将陈旧 Agent session 标为 `failed`，错误信息为 `profile-card generation interrupted or timed out`。
2. 将对应 Profile Card job 标为 `failed`，写入 `last_error`、`last_phase='failed'`、`completed_at`。
3. 若 Profile group 没有任何可用 item，则标为 `failed`；若已有旧 item，则保留 `ready`，只记录翻译或再生成状态。
4. 启动时对陈旧 Profile Card job 执行一次恢复扫描。
5. 对 `attempts < 2` 且最新源码 job 仍匹配的项目，可自动重试一次；超过次数只标失败，等待用户手动点击。

### 5. 幂等与重试策略

继续使用现有唯一键：

```text
<project_id>:<source_job_id>:<locale>
```

旧设计曾计划复用同一个幂等行并递增 `attempts`。经 `agy` 评审后，该设计被废弃：复用同一行会覆盖 `session_id`、`last_error`、`started_at` 和 `completed_at`，导致 `/tasks` 无法追溯历史失败。

新设计改为：

- 每次 attempt 插入一条新的 `project_space_profile_jobs` 记录。
- 使用 `dedupe_key = <project_id>:<source_job_id>:<locale>` 表示同源同语言逻辑任务。
- `idempotency_key` 作为单条 attempt 的唯一键，例如 `<dedupe_key>:<attempt_no>` 或 `<dedupe_key>:<uuid>`。
- 使用 PostgreSQL 部分唯一索引保证同一个 `project_id/source_job_id/locale` 同时最多一条 active job。

建议索引：

```sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_active_profile_card_jobs
ON project_space_profile_jobs (project_id, source_job_id, locale)
WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS idx_profile_card_jobs_project_recent
ON project_space_profile_jobs (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profile_card_jobs_status_heartbeat
ON project_space_profile_jobs (status, last_heartbeat_at);
```

触发规则：

- 没有 job：创建 job，`attempts=1`，启动 session。
- job 为 `success` 且 `force=false`：不启动，返回当前状态。
- job 为 `pending/processing` 且未陈旧：不启动，返回当前状态。
- job 为 `pending/processing` 但已陈旧：先标失败；是否重试取决于触发来源。
- job 为 `failed`：新建下一条 attempt 记录。
- `force=true`：如果没有未陈旧运行任务，则复用该行重试；如果已有未陈旧运行任务，不再并发启动第二条。

并发控制：

- 触发流程必须在数据库事务内执行。
- 对同一 `project_id/source_job_id/locale` 的候选行使用 `SELECT ... FOR UPDATE`。
- 插入 active job 时捕获部分唯一索引冲突，冲突时重新读取现有 active job 并返回 `202 Accepted` 或业务冲突响应，不返回 500。

每次启动 session 后必须立即回写：

- `session_id`
- `locale`
- `trigger_kind`
- `status='processing'`
- `last_phase='tools'`
- `started_at`
- `last_heartbeat_at`

### 6. 持久化失败闭环

修改 `executeCardStrategy` 对 `project_profile_card` 的成功判定：

- LLM 合成成功不等于整个任务成功。
- 对 Profile Card，必须在 `persistProjectProfileCard` 成功后才把 `finalStatus` 设置为 `success`。
- 如果持久化失败：
  - `agent_sessions.status = failed`
  - `project_space_profile_jobs.status = failed`
  - `project_space_profile_groups.status = failed`
  - `error_message` 和 `last_error` 记录持久化失败原因。

持久化阶段应使用不受父级取消影响、但保留上下文值的短超时 context：

```go
persistBase := context.WithoutCancel(ctx)
persistCtx, cancel := context.WithTimeout(persistBase, 15*time.Second)
defer cancel()
```

这样避免 LLM context 刚好到期导致数据库写入被取消，同时保留 request/session 关联上下文。

同时在关键阶段更新 job：

- 工具执行前: `last_phase='tools'`
- 合成前: `last_phase='synthesizing'`
- 持久化前: `last_phase='persisting'`
- 成功后: `last_phase='success'`、`completed_at=now`
- 失败后: `last_phase='failed'`、`completed_at=now`、`last_error`

### 7. 自动触发逻辑改造

`pkg/api/router.go` 中的 `triggerProfileCardGeneration` 改为调用新的协调服务：

```go
profileCardService.TriggerAuto(ctx, pid)
```

`StartBackgroundTasks` 启动时：

1. 先执行 `RecoverStale(ctx)`。
2. 再订阅 `JobCompletedChannel`。

这样部署重启后能发现旧的 `running/processing` 状态，并把它们转成失败。

经 `agy` 评审后，启动恢复不自动重试，避免服务重启时对 LLM provider 造成惊群。自动重试只允许由新的代码分析完成事件触发；老的陈旧任务由用户在项目页手动重试。

### 8. 状态响应增强

建议增强 `SpaceProfileStatusResponse`：

- `updated_at`
- `is_stale`
- `can_retry`
- `active_jobs`
- `last_error`
- `last_phase`

前端可直接根据这三个字段展示状态和按钮。为兼容现有调用，新增字段都是可选字段。

### 9. 结构化日志

所有 Profile Card 任务生命周期事件必须记录结构化日志，字段至少包括：

- `event`: `profile_card.triggered` / `profile_card.skipped` / `profile_card.started` / `profile_card.phase` / `profile_card.persisted` / `profile_card.failed` / `profile_card.stale_recovered`
- `project_id`
- `source_job_id`
- `profile_job_id`
- `session_id`
- `locale`
- `trigger_kind`
- `phase`
- `attempts`
- `duration_ms`
- `error`

日志不替代数据库状态，但用于事故复盘和容器日志检索。

### 9.1 Panic 防护

所有新增异步 goroutine 的入口都必须包含 `defer recover()`：

- 记录 panic 和堆栈。
- 将关联 `agent_sessions` 标为 failed。
- 将关联 `project_space_profile_jobs` 标为 failed。
- 将 `project_space_profile_groups` 标为 failed 或保留已有 ready 文件并记录错误。

`executeCardStrategy` 已有 panic recover，但协调服务新开 goroutine 或 future worker 也必须单独防护，避免 panic 逃逸导致 API 进程崩溃。

### 9.2 Heartbeat

Profile Card 生成阶段必须刷新 `last_heartbeat_at`：

- job 创建后。
- 工具执行开始前。
- 每个工具步骤成功或失败后。
- synthesis 开始前。
- synthesis 结束后。
- persist 开始前。
- persist 完成或失败后。

陈旧判断使用 `COALESCE(last_heartbeat_at, updated_at, started_at, created_at)`。

### 10. Prometheus 指标

建议在 `pkg/metrics` 新增：

- `codescalpel_profile_card_jobs_total{status,trigger_kind,locale}`
- `codescalpel_profile_card_jobs_in_progress{locale}`
- `codescalpel_profile_card_stale_recovered_total{action}`
- `codescalpel_profile_card_duration_seconds{locale,trigger_kind}`
- `codescalpel_profile_card_phase_duration_seconds{phase,locale}`

如果实现阶段评估指标过多，最小必需集为 `jobs_total`、`jobs_in_progress`、`stale_recovered_total` 和 `duration_seconds`。

## 前端变更点

### 1. API 客户端

在 `web/app/src/lib/api.ts` 增加：

```ts
regenerateProfileCard: (projectId: string, data?: { force?: boolean }) =>
  fetchApi<SpaceProfileTriggerResponse>(`/projects/${projectId}/space/profile-card/regenerate`, {
    method: 'POST',
    body: JSON.stringify(data ?? { force: true }),
  })
```

新增 `SpaceProfileTriggerResponse` 类型。

### 2. 项目详情页 Profile Card 区块

修改 `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`：

- 不再只在 `profileCard.found` 时显示 Profile Card 区块。
- 当项目已有成功分析 job 时，始终显示一个 Profile Card 区块。
- 状态文案：
  - `ready`: 展示内容和 Space 链接。
  - `generating`: 展示生成中，并提供禁用或谨慎可用的重试按钮。
  - `failed`: 展示错误信息和“重试生成”按钮。
  - `missing`: 展示“尚未生成”和“生成 Profile Card”按钮。
- 按钮使用 `RefreshCw` 或 `WandSparkles` 图标。
- 点击按钮后调用手动触发 API，并 invalidate：
  - `['space-profile-card', projectId, locale]`
  - `['jobs', projectId]`
  - Space tree 查询相关 key。

### 3. 前端轮询

当 `profileCard.status.status === 'generating'` 时，Profile Card query 每 3 秒轮询一次。状态为 `ready` 或 `failed` 后停止轮询。

## `/tasks` 可观测设计

### 1. 后端观测 API

在现有 observability 下新增：

```text
GET /api/v1/observability/profile-cards
```

查询参数：

- `limit`: 默认 50，最大 100。
- `offset`: 默认 0。
- `status`: 可选，过滤 `pending/processing/success/failed`。
- `stale`: 可选，`true` 时只返回陈旧任务。

响应体：

```json
{
  "generated_at": "2026-05-22T14:10:00Z",
  "summary": {
    "jobs_total": 12,
    "pending": 0,
    "processing": 1,
    "success": 8,
    "failed": 3,
    "stale": 1,
    "manual_triggers": 2,
    "auto_triggers": 10
  },
  "active": [],
  "stale": [],
  "recent": []
}
```

`ObservedProfileCardJob` 字段：

```go
type ObservedProfileCardJob struct {
    ID             string  `json:"id"`
    ProjectID      string  `json:"project_id"`
    ProjectName    string  `json:"project_name"`
    SourceJobID    string  `json:"source_job_id"`
    SessionID      *string `json:"session_id,omitempty"`
    Locale         string  `json:"locale"`
    Status         string  `json:"status"`
    TriggerKind    string  `json:"trigger_kind"`
    LastPhase      string  `json:"last_phase"`
    Attempts       int     `json:"attempts"`
    IsStale        bool    `json:"is_stale"`
    CanRetry       bool    `json:"can_retry"`
    LastError      string  `json:"last_error,omitempty"`
    CreatedAt      string  `json:"created_at"`
    StartedAt      *string `json:"started_at,omitempty"`
    CompletedAt    *string `json:"completed_at,omitempty"`
    LastHeartbeatAt *string `json:"last_heartbeat_at,omitempty"`
    AgeSeconds     int64   `json:"age_seconds"`
}
```

权限规则与现有 observability 一致：只展示当前用户拥有或公开项目的任务。

查询必须使用索引和分页，禁止全表扫描后在内存中过滤全部历史任务。

### 2. `/tasks` Overview

`/tasks` 首页新增一个 Profile Cards 卡片：

- Total
- Processing
- Stale
- Failed

点击进入 `/tasks/profile-cards`。

### 3. `/tasks/profile-cards` 页面

新增文件：

- `web/app/src/app/(dashboard)/tasks/profile-cards/page.tsx`

页面区域：

- 顶部统计：total、processing、stale、failed、success rate。
- Active jobs：展示正在生成的项目、语言、阶段、运行时长、session 链接。
- Stale jobs：突出显示陈旧任务，提供跳转到 codeset 页面处理。
- Recent jobs：展示最近成功/失败/跳过。
- 每行显示：项目名、语言、状态、阶段、触发来源、attempts、age、错误摘要。

### 4. `/tasks/active`

`/tasks/active` 继续展示 active agent sessions，但需把 `strategy='project_profile_card'` 的 session 标识为“Profile Card 生成”，并显示语言、关联项目和阶段。若实施量允许，可以同时调用 `/observability/profile-cards`，把 active Profile Card job 作为后端任务卡片合并展示。

### 5. i18n 和导航

新增文案：

- `layout.tasksProfileCards`
- `tasks.profileCardsDesc`
- `profileCard.obs.*`

`web/app/src/app/(dashboard)/tasks/layout.tsx` 新增 Profile Cards tab。

### 6. 任务中心操作策略

第一版 `/tasks/profile-cards` 提供观测、跳转和单条取消操作，不提供批量重试按钮。原因是批量重试会放大 LLM provider 故障。单项目重试仍在 codeset 页面完成。

后续可在页面增加单条“重试”按钮，但必须复用同一个手动触发 API 和幂等策略。

### 7. 取消 API

新增受认证路由：

```text
POST /api/v1/projects/:id/space/profile-card/cancel
```

请求体：

```json
{
  "profile_job_id": "..."
}
```

行为：

- 校验用户对项目有写权限。
- 校验 job 属于该项目且状态为 `pending/processing`。
- 若 job 有 `session_id`，调用现有 Agent session 取消机制。
- 将 Profile Card job 标为 `failed` 或 `cancelled`。如果不新增 `cancelled` 枚举，则使用 `failed` 并写入 `last_error='cancelled by user'`。
- `/tasks/profile-cards` 对 active job 展示取消按钮。

## 接口兼容性影响

- 新增 POST API，不破坏现有 GET API。
- 状态响应新增可选字段，不破坏老前端。
- 不改变 `profile-card.md` 和 `profile-card.en.md` 的路径约定。

## 数据结构变更

不新增数据库表，但新增 `project_space_profile_jobs` 可空列：

- `locale`
- `dedupe_key`
- `session_id`
- `trigger_kind`
- `last_phase`
- `started_at`
- `completed_at`
- `last_heartbeat_at`

这些字段均为可空字段，对老数据兼容。上线后新任务必须写入。

同时新增部分唯一索引，保证同源同语言同时只有一条 active job。旧的 `idempotency_key` 唯一索引继续保留，但新 attempt 的 `idempotency_key` 必须包含 attempt 唯一后缀，不能再只使用 `<project_id>:<source_job_id>:<locale>`。

## 回滚方案

如果发布后出现问题：

1. 回滚后端镜像，停止新增 API 和启动恢复逻辑。
2. 回滚前端镜像，隐藏按钮。
3. 已写入的 `profile-card.md` 可保留，因为它只是 Space 普通文件版本。
4. 如错误地标记了失败，可通过重新分析项目或手动触发旧版本恢复。

## 验证方案

### 后端单元测试

- `Trigger` 在无成功分析 job 时返回 409 类错误。
- `Trigger` 在无 Agent runner 时返回 503 类错误。
- 已有未陈旧 `processing` job 时不会重复启动 session。
- 陈旧 `processing` job 会被标失败；手动触发时创建新的 attempt。
- `force=true` 不会并发启动未陈旧任务的第二个 session。
- 并发两次手动触发只有一条 active job，另一次返回已有任务。
- `RecoverStale` 能把 orphaned `agent_sessions.running` 和 `project_space_profile_jobs.processing` 标失败。
- `persistProjectProfileCard` 失败时，Profile Card job/group 能进入失败态。
- `observability/profile-cards` 能返回 active、stale、recent，并正确按用户权限过滤。
- 老数据缺少 `session_id/locale` 时，观测层不会 panic，并能尽量回退展示。
- 单元测试使用 mock `AgentRunner`，避免 `time.Sleep()` 等异步等待。

### 后端集成验证

- 对当前项目调用手动触发 API，返回 `202`。
- 数据库中出现新的 Profile Card session。
- 生成完成后 `project_space_items` 出现 `profile-card.md`。
- `GET /space/profile-card?lang=zh` 返回 `found: true`。
- `GET /space/tree` 返回至少 1 个文件。
- `GET /observability/profile-cards` 能看到该项目最近成功任务，并且 `stale=0`。
- 手动制造陈旧任务后，`/observability/profile-cards` 能把它归入 stale。

### 前端验证

- 打开 `http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0`。
- 未生成时能看到 Profile Card 区块和按钮。
- 点击按钮后按钮进入 loading/disabled 状态。
- 生成中状态会自动刷新。
- 成功后页面展示 Profile Card 内容，并可跳转 Space。
- 打开 `http://192.168.67.3:3000/tasks` 能看到 Profile Cards 入口。
- 打开 `http://192.168.67.3:3000/tasks/profile-cards` 能看到 active/stale/recent 列表。

### 部署验证

- `go test ./pkg/api/... ./pkg/agent/...`
- `go test ./...`
- `npm` 或项目现有前端构建命令通过。
- `docker compose -f deployments/docker-compose.yml up -d --build server`
- `docker compose -f deployments/docker-compose.yml up -d --build web`，如该 compose 中前端服务名不同，以实际服务名为准。

## 监控和发布建议

- 发布后先观察当前项目是否恢复。
- 查询陈旧任务：

```sql
select * from project_space_profile_jobs
where status in ('pending', 'processing')
  and updated_at < now() - interval '6 minutes';
```

- 查询陈旧 Agent session：

```sql
select * from agent_sessions
where strategy = 'project_profile_card'
  and status in ('pending', 'running')
  and updated_at < now() - interval '6 minutes';
```

## agy 评审关注点

请重点评审：

- 新增 `session_id/locale/trigger_kind/last_phase/*_at` 是否足以支撑健壮恢复和 `/tasks` 可观测。
- 每次 attempt 一行 + active 部分唯一索引是否比复用 `idempotency_key` 更可靠。
- 启动恢复是否应该自动重试，还是只标失败等待用户点击。
- 手动触发 API 的鉴权和幂等策略是否有漏洞。
- `executeCardStrategy` 的成功/失败闭环是否覆盖持久化失败。
- `/tasks/profile-cards` 是否应该只观测，还是应提供单条重试操作。
