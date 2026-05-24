# 部署与验证

## 文档信息

- Task ID: 202605221001-profile-card-generation-recovery
- 日期: 2026-05-22
- 验证环境: 本地 Docker Compose，API `localhost:8080`，前端 `localhost:3000`

## 构建与测试

### 后端测试

执行：

```bash
/usr/local/go/bin/go test ./...
```

结果：通过。

覆盖重点：

- Profile Card 触发服务不会重复启动已有 active job。
- 陈旧 Profile Card job 会被恢复为 failed。
- 仍有健康 heartbeat 的 active Profile Card session 不会被恢复扫描误杀。
- Agent、API、worker、integration 等现有测试均通过。

### 前端构建

执行：

```bash
npm run build
```

目录：`web/app`

结果：通过。构建产物包含：

- `/tasks/profile-cards`
- `/codesets/[id]`

### Docker 部署

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build server frontend
```

结果：通过，`codescalpel-server` 与 `codescalpel-frontend` 均已重新创建并启动。

## 启动迁移与恢复验证

server 日志显示：

- `Database migration completed`
- `MigrateProfileCardJobs: indexes ready`
- `idx_active_profile_card_jobs`、`idx_profile_card_jobs_project_recent`、`idx_profile_card_jobs_status_heartbeat`、`idx_profile_card_jobs_dedupe_recent` 已创建或确认存在。

启动恢复发现并处理当前项目的两条陈旧任务：

- `0300e680-07c9-4976-a3e3-b6b61c75c34d`，locale `zh`，标记为 failed。
- `0bd10249-2432-47d8-a316-fbca5f77aba4`，locale `en`，标记为 failed。

## API 验证

### 登录

使用 `admin@codescalpel.local` 登录成功，获取 JWT token。

### `/tasks` 可观测 API

执行：

```bash
GET /api/v1/observability/profile-cards
```

恢复后、手动触发前结果摘要：

- `jobs_total: 2`
- `failed: 2`
- `stale: 0`
- `active: []`

说明旧卡住任务已完成失败闭环，不再处于 stale 或 processing。

### 手动触发 Profile Card

执行：

```bash
POST /api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/profile-card/regenerate
```

结果：`202 Accepted`。

新建两条任务：

- 中文 job `b0756e93-be77-46a4-a9f4-5bd4ec6a960a`，session `177ea5f8-005f-45f7-982e-6471cf2c59de`
- 英文 job `264b3278-79f0-4e82-8740-f8a823761db4`，session `b4489e92-7768-48a1-a94b-677b78e95fbc`

### 生成过程观测

`/api/v1/observability/profile-cards` 在生成中返回：

- `processing: 2`
- `active` 中两条任务 `last_phase: synthesizing`
- `stale: 0`

说明 `/tasks` 任务中心可观测数据已能显示 active、phase、session 和 stale 判断。

### 生成完成验证

轮询结果：

- `summary.success: 2`
- `summary.failed: 2`（历史失败保留）
- `summary.processing: 0`
- `summary.stale: 0`
- 最近两条任务均为 `status: success`、`last_phase: success`

Profile Card 内容接口：

```bash
GET /api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/profile-card?lang=zh
```

结果：

- `found: true`
- `status: ready`
- `item.path: profile-card.md`

Space tree：

```bash
GET /api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/tree
```

结果：

- `total_files: 2`
- 文件包含 `profile-card.md`
- 文件包含 `profile-card.en.md`

### 前端路由验证

执行：

```bash
curl http://localhost:3000/tasks/profile-cards
curl http://localhost:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0
```

结果：均返回 HTTP `200`。

## agy 评审验证

已对设计方案和实际代码 diff 分别调用本机 `agy` 评审。

设计评审结果已记录在 `06-agy-design-review.md`。

代码评审结果已记录在 `07-agy-code-review.md`。代码评审提出 3 个 must-fix：

- Profile Card summary 不能 O(N) 全量加载。
- RecoverStale 不能误杀 heartbeat 健康的 active session。
- 自动触发 listener 需要 panic 防护。

以上 3 项均已采纳并通过后端测试。

## 未完成或限制

- `/tasks/profile-cards` 当前提供观测、跳转和停止 active job，不提供批量重试，避免放大 LLM provider 故障。
- 当前写权限仍按项目 owner 判断，符合现有项目权限模型；未来团队权限上线后需改为统一写权限 helper。

## 验证结论

本次修复已通过构建、测试、部署和症状级验证。目标项目现在已经生成 `profile-card.md` 和 `profile-card.en.md`，`/tasks` 任务中心也能观测 Profile Card 任务状态。
