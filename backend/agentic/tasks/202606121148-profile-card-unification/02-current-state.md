# 02 现状分析：Profile Card 与文轨合一接手勘察

## 接手基线

本次为接力任务。接手后第一步执行 `git status --short` 与 `git diff --stat`，确认 worktree 已有前任 agent 未提交改动，未推倒重来。

接手时已存在改动集中在：

- `internal/models`：`ArtifactTrackReadme` / `JobTypeArtifactReadme` 主体已更名为 `profile` / `artifact.profile`。
- `pkg/artifact`：文轨 handler、prompt、processor、orchestrator 测试已大体改成 `ProfileHandler`，且已加入耦合与复杂度证据。
- `pkg/scripts/executor.go`、`cmd/worker/main.go` 已接入 `ArtifactTrackProfile`。
- `internal/bootstrap/migrate_artifact_readme_to_profile.go` 已创建，但缺单测。
- 前端概览页、术语册页、`lib/api.ts`、`useUnifiedTasks.ts` 已有局部改动，前任记录称前端 build 曾通过。

## 接手发现的问题

1. `pkg/api/profilecard/` 仍保留旧 agent 会话生成链：`regenerate` / `cancel` 路由、`AgentRunner`、`ProjectSpaceProfileJob` outbox、stale recovery、自动订阅分析完成后触发生成，未收编到 profile 轨。
2. `pkg/agent/profile_card_strategy.go` 与 `pkg/agent/space_profile.go` 仍会把 agent 合成结果持久化为 `profile-card.md` / `profile-card.en.md`，这是旧链路核心。
3. API router 创建了 artifact service，但未注入 `pkg/artifact.Orchestrator`，导致新增 rerun endpoint 即使注册也会返回 unavailable。
4. `pkg/api/artifact/rerun.go` 从最新 `artifact_runs` 取 `analysis_version`，不满足“取最新成功分析版本”的要求。
5. `pkg/api/space.GetProfileCard` 仍读取旧 Space 根目录 `profile-card.md` / `profile-card.en.md`，不是最新 `profile` 轨产物。
6. 迁移缺幂等单测；rerun 缺 owner、冲突、版本选择单测。
7. ADR 0020 仍写 `artifact.readme` 与「项目导读」文轨定位，缺本任务增补节。
8. 前端概览页仍残留旧 profile-card fallback 路径与旧任务观测入口文案。

## 影响范围

- 后端：`pkg/artifact`、`pkg/api/artifact`、`pkg/api/space`、`pkg/api/router`、`pkg/agent`、`internal/bootstrap`、`internal/models`。
- 前端：codeset 概览页、术语册页、API client、统一任务取消逻辑。
- 数据：只做幂等 UPDATE 迁移，将历史 `artifact_runs.track='readme'` 与 `jobs.job_type='artifact.readme'` 改为 profile 新值；不删表、不改 schema。

## 残留分类

全链路搜索后，产物意义上的旧 `readme` 仅保留在迁移代码与迁移单测中，用于识别历史值；作者源码 `README`、术语册 `source_readme` 背景通道、既有文档模板「项目导读文档」不属于本次 profile 轨产物命名。
