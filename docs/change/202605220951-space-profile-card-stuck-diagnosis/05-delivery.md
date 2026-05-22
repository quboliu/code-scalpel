# 交付总结与闭环

## 文档信息

- Task ID: 202605220951-space-profile-card-stuck-diagnosis
- 日期: 2026-05-22
- 任务类型: 只读诊断分析

## 任务目标

分析 `http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0/space` 中没有 `profile-card.md` 长文档的原因，判断它是正常生成中，还是生成链路出现异常。

## 关键结论

这不是源码分析还在正常进行中，而是 Profile Card 生成链路卡在了后半段。

项目 `d90cc154-53cc-4693-809b-94d201f26af0` 的代码分析任务已经成功完成，成功任务 ID 为 `c91b4259-53f5-47f9-8b59-45a7aa3514e9`，完成时间为 `2026-05-22 13:46:03 UTC`。分析成功后，系统确实触发了中英文两条 Profile Card 生成任务，但当前数据库里没有任何 `project_space_items` 记录，因此 `profile-card.md` 和 `profile-card.en.md` 都没有被持久化到 Space。

## 证据摘要

- `jobs` 表显示最新代码分析任务状态为 `success`，进度 `100`。
- `/api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/profile-card/status` 返回 `status: generating`、`translation_status: missing`。
- `/api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/profile-card?lang=zh` 返回 `found: false`。
- `/api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/tree` 返回 `total_files: 0`。
- `project_space_items` 对该项目为 0 行。
- `project_space_profile_jobs` 中中英文两条任务均为 `processing`，没有 `last_error`。
- `agent_sessions` 中中英文两条 `card/project_profile_card` 会话均为 `running`。
- `agent_steps` 显示两条会话都已经完成 4 个工具步骤：`list_packages`、`get_call_hotspots`、`get_coupling_report`、`get_complexity_report`，之后没有进入成功持久化。

## 原因判断

当前现象最符合以下链路：

1. Worker 完成 Go 项目分析，并发出 job completed 通知。
2. API 侧 `subscribeProfileCardGeneration` 收到通知。
3. `triggerProfileCardGeneration` 为 `zh` 和 `en` 创建 Profile Card 生成任务。
4. Agent 会话执行完图谱取数工具步骤。
5. 最终长文档合成阶段没有完成，导致 `persistProjectProfileCard` 没有执行。
6. 因此没有写入 `project_space_items`，前端 Space 页面自然看不到 `profile-card.md`。

从数据库状态看，这两条任务已经卡在 `processing/running` 超过默认 `AGENT_MAX_TIMEOUT=5m` 的预期范围，不应再视为正常“进行中”。更准确的状态是“生成任务陈旧卡住”。

## 影响范围

- 影响当前项目的 Space 长文档展示。
- 不影响该项目的代码分析结果本身。
- 不影响 `gin (default sample)` 项目是否存在，也不影响图谱数据已生成的事实。

## 建议处理

后续应作为修复任务处理：

- 给 Profile Card 最终合成阶段增加可靠超时和失败闭环，确保 LLM 调用或 provider 异常时能把 `agent_sessions`、`project_space_profile_jobs`、`project_space_profile_groups` 标为失败。
- 增加陈旧 `processing/running` 任务的恢复或重试机制。
- 修复后手动重置或重试本项目的两条 Profile Card 任务，让系统重新生成 `profile-card.md` 和 `profile-card.en.md`。

## 闭环状态

本次为只读诊断任务，已闭环“为什么没有长文档”的分析结论；未实施代码修复。当前长文档仍未生成，需要后续修复任务处理。
