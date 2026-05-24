# 交付总结与闭环

## 文档信息

- Task ID: 202605221001-profile-card-generation-recovery
- 日期: 2026-05-22
- 闭环状态: 已闭环

## 改了什么

本次永久修复了 Profile Card 生成任务因服务重启或异步执行中断而永久卡在 `generating/processing/running` 的问题，并将 Profile Card 任务纳入 `/tasks` 任务中心。

核心改动：

- 增强 `project_space_profile_jobs` 数据模型，新增 `locale`、`dedupe_key`、`session_id`、`trigger_kind`、`last_phase`、`started_at`、`completed_at`、`last_heartbeat_at` 等可观测字段。
- 新增启动迁移，创建 active 部分唯一索引和观测查询索引。
- 新增 Profile Card 协调服务，统一处理自动触发、手动触发、取消、陈旧恢复和幂等。
- 自动触发改为调用协调服务，并增加 listener/callback panic 防护。
- Agent 执行过程中回写 Profile Card phase/heartbeat，持久化成功才算任务成功。
- 持久化失败、合成失败、服务恢复扫描都能把 job/session/group 标为失败。
- 新增 `POST /space/profile-card/regenerate` 和 `POST /space/profile-card/cancel`。
- 新增 `/api/v1/observability/profile-cards`。
- 新增前端 `/tasks/profile-cards` 页面。
- 项目详情页新增 Profile Card 生成/重试按钮和状态展示。

## 为什么这么改

根因不是代码分析未完成，而是 Profile Card 生成运行在 API 进程内的异步 goroutine 中。服务在生成中途重启后，数据库状态没有恢复，旧 job 的幂等键又阻止重新触发，导致 Space 永久没有 `profile-card.md`。

永久修复必须满足四点：

- 数据库状态可恢复。
- 触发逻辑幂等且抗双击并发。
- 失败必须落库，不能只写日志。
- 运维和用户能在 `/tasks` 看到任务是否卡住、卡在哪个阶段。

## 改动文件

主要文件：

- `internal/models/project_space.go`
- `internal/bootstrap/migrate_profile_card_jobs.go`
- `cmd/server/main.go`
- `pkg/api/profilecard/*`
- `pkg/api/observability/*`
- `pkg/api/router.go`
- `pkg/agent/engine.go`
- `pkg/agent/space_profile.go`
- `pkg/api/space/dto.go`
- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- `web/app/src/app/(dashboard)/tasks/profile-cards/page.tsx`
- `web/app/src/app/(dashboard)/tasks/layout.tsx`
- `web/app/src/app/(dashboard)/tasks/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

## 配置/接口/数据变更

### 数据变更

`project_space_profile_jobs` 新增可空列和索引。旧数据兼容。

新增部分唯一索引：

- `idx_active_profile_card_jobs`

新增查询索引：

- `idx_profile_card_jobs_project_recent`
- `idx_profile_card_jobs_status_heartbeat`
- `idx_profile_card_jobs_dedupe_recent`

### 接口变更

新增接口：

- `POST /api/v1/projects/:id/space/profile-card/regenerate`
- `POST /api/v1/projects/:id/space/profile-card/cancel`
- `GET /api/v1/observability/profile-cards`

增强接口：

- `GET /api/v1/observability/summary` 新增 `profile_cards` summary。
- `SpaceProfileStatus` 前端类型新增可观测字段。

## 验收项完成情况

- 当前项目 `d90cc154-53cc-4693-809b-94d201f26af0` 已成功生成 `profile-card.md` 和 `profile-card.en.md`。
- 服务重启后旧的 `processing/running` 任务已被恢复扫描标为 failed。
- 手动按钮后端 API 已验证返回 `202 Accepted`。
- 新生成任务可在 `/observability/profile-cards` 中看到 active、phase、session、stale。
- 生成完成后 `profile-card?lang=zh` 返回 `found:true/status:ready`。
- `/tasks/profile-cards` 和目标 codeset 页面均返回 HTTP 200。
- `go test ./...` 通过。
- `npm run build` 通过。
- `docker compose ... up -d --build server frontend` 通过。
- 设计和代码均已通过本机 `agy` 评审，合理意见已采纳。

## 验证证据

- `space/tree` 返回 `total_files: 2`，包含 `profile-card.md` 和 `profile-card.en.md`。
- `/space/profile-card?lang=zh` 返回 `found:true`、`status:ready`。
- `/observability/profile-cards` 最终返回 `success:2`、`processing:0`、`stale:0`。
- 前端 `/tasks/profile-cards` 返回 HTTP 200。
- 前端 `/codesets/d90cc154-53cc-4693-809b-94d201f26af0` 返回 HTTP 200。

## 回滚预案

如需回滚：

1. 回滚后端和前端镜像。
2. 新增的可空列可以保留，不影响旧代码读取。
3. 新增的索引可以保留；若必须清理，可手动 drop `idx_active_profile_card_jobs`、`idx_profile_card_jobs_project_recent`、`idx_profile_card_jobs_status_heartbeat`、`idx_profile_card_jobs_dedupe_recent`。
4. 已生成的 `profile-card.md` 和 `profile-card.en.md` 是 Space 普通文件版本，可以保留。

## 已知限制

- `/tasks/profile-cards` 暂不提供批量重试。
- 当前手动触发权限按项目 owner 控制；团队协作权限上线后需接入统一写权限判断。

## 上线建议

本地验证已通过，可以发布。上线后建议观察：

- `project_space_profile_jobs` 中长期 `pending/processing` 数量。
- `/tasks/profile-cards` stale watchlist。
- Profile Card 失败错误分布。
- LLM provider 失败和耗时。
