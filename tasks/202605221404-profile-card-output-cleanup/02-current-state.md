# 现状分析

## 文档信息

- Task ID: `202605221404-profile-card-output-cleanup`
- 日期: 2026-05-22

## 现象确认

通过数据库查询当前运行环境，项目 `d90cc154-53cc-4693-809b-94d201f26af0` 的两个 Profile Card 文件均存在对话式前缀：

- `profile-card.md` 当前版本开头为“好的，这是根据您提供的分析数据生成的 Gin Web 框架深度画像报告。”
- `profile-card.en.md` 当前版本开头为“好的，遵照您的指示，以下是根据提供的分析数据生成的深度画像文章。”

这说明问题不是静态仓库文件，而是运行时 LLM 生成结果被原样保存到了 `project_space_revisions.content_text`。

## 当前功能实现位置

- Profile Card skill seed: `internal/bootstrap/seed_skills.go`
- Profile Card 任务启动: `pkg/api/profilecard/service.go`
- Agent strategy synthesis: `pkg/agent/engine.go`
- Markdown 合成器: `pkg/agent/synthesizer.go`
- Space 文件持久化: `pkg/agent/space_profile.go`

## 关键代码路径

1. `pkg/api/profilecard/service.go` 的 `startAttempt` 调用 `runner.RunSkill`，传入 `project_profile_card` skill。
2. `pkg/agent/engine.go` 执行该 skill 的工具步骤。
3. 工具步骤完成后调用 `e.synthesizer.Synthesize(ctx, strat.Description, history, strat.Prompt)`。
4. `pkg/agent/synthesizer.go` 将通用 system prompt、skill prompt 和工具结果发给 LLM。
5. `pkg/agent/engine.go` 对 `project_profile_card` 调用 `persistProjectProfileCard`。
6. `pkg/agent/space_profile.go` 仅检查 UTF-8，然后把 `report` 原样写入 `project_space_revisions.content_text`。
7. `SetSuccess` 也保存同一份未清理的 `report` 到 Agent session result。

## 数据流与调用链

```text
profilecard.Service.startAttempt
  -> AgentRunner.RunSkill(project_profile_card)
  -> Engine.executeStrategy
  -> Synthesizer.Synthesize
  -> Engine.persistProjectProfileCard
  -> project_space_revisions.content_text
  -> /api/v1/projects/:id/space/profile-card
  -> Codeset Overview / Space Markdown 渲染
```

## 已知问题

1. Profile Card 专用 prompt 只要求“适合直接保存为 profile-card.md”，没有禁止“好的”“以下是”等对话式前缀。
2. 通用 synthesizer prompt 包含“根据下面提供的分析步骤和数据，生成一份...”这样的表达，容易诱导模型复述成正文前缀。
3. 通用 synthesizer prompt 第 4 条硬编码“使用中文输出”。运行环境证据显示英文 job 的 `agent_sessions.output_language` 已经是 `en`，输入 JSON 也包含 `"output_language":"en"`，但最终 synthesis 没有把这个语言要求注入 system prompt，因此 `profile-card.en.md` 仍输出中文。
4. `persistProjectProfileCard` 不做任何 Markdown 正文清洗。
5. 清洗不在 `SetSuccess` 前执行时，Agent session result 和 Space 文件会不一致。
6. 当前线上已有坏 revision，需要处理当前数据，否则页面仍会展示旧问题。

## 相关表结构

- `project_space_items`: 保存 Space 文件元数据和 `current_revision_id`。
- `project_space_revisions`: 保存 `content_text`，是页面展示 Profile Card 的直接内容来源。
- `agent_sessions`: 保存 session result，用于任务回溯和可观测性。

本次不需要修改表结构。

## 可能受影响的上下游

- 上游：LLM completion 输出和 skill prompt。
- 下游：Space 页面、Overview 页面、Tasks 中的 Agent session result。
- 横向影响：若清洗逻辑只在 Profile Card 分支调用，则不会影响其他报告生成 skill。
