# 05 交付总结与闭环：Space Profile Card 生成诊断

## 文档信息

- Task ID: 202605220927-space-profile-card-generation-diagnosis
- 日期: 2026-05-22
- 负责人: Codex

## 1. 任务目标

诊断用户访问 `http://192.168.67.3:3000/codesets/aa3437ec-b68c-4eef-ba24-6ef332695395/space?path=profile-card.md` 时认为 `profile-card.md` “没有正式工作”的原因，并回答该文件的生成时机。

## 2. 结论

`profile-card.md` 的正式自动生成时机是：项目分析 job 成功完成后，API 侧监听 `job_completed` 通知，调用 `triggerProfileCardGeneration`，再运行 `project_profile_card` skill。Agent session 成功后，`persistProjectProfileCard` 会把内容写入 `profile-card.md` 或 `profile-card.en.md`，并更新 `project_space_profile_groups` 与 `project_space_profile_jobs` 状态。

当前项目 `aa3437ec-b68c-4eef-ba24-6ef332695395` 没有正式生成，是因为：

- `jobs` 表中该项目没有任何分析 job 记录。
- `project_space_profile_groups` 中该项目没有记录。
- `project_space_profile_jobs` 中该项目没有记录。
- 当前存在的 `profile-card.md` 是 seed/demo 文件，`source_kind=manual`，不是 `project_profile_card` skill 生成结果。

## 3. 关键证据

- 数据库 `projects` 中存在项目 `Space Launch Demo`。
- 数据库 `jobs` 对该项目返回 0 行。
- 数据库 `project_space_profile_groups` 对该项目返回 0 行。
- 数据库 `project_space_profile_jobs` 对该项目返回 0 行。
- 数据库 `project_space_items` 中存在 `profile-card.md`：
  - `file_kind=markdown`
  - `source_kind=manual`
  - `profile_role` 为空
  - `source_session_id` 为空
  - `source_job_id` 为空
- 浏览器访问 Space URL 返回 200，右侧 Markdown 预览能渲染 H1 和正文，`.things-markdown` 存在，Console 无错误。

## 4. 相关实现路径

- 触发监听：`pkg/api/router.go`
  - `StartBackgroundTasks`
  - `subscribeProfileCardGeneration`
  - `triggerProfileCardGeneration`
- 持久化生成结果：`pkg/agent/space_profile.go`
  - `persistProjectProfileCard`
  - `ensureProfileGroup`
  - `ensureProfileItem`
- Space 文件读取：`pkg/api/space/service.go`
  - `GetContent`
  - `GetProfileCard`
- Space 页面：`web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`

## 5. 页面行为说明

Space 页面当前是左右双栏：

- 左侧主栏：Markdown/CSV 的编辑 textarea，会显示 Markdown 源码。
- 右侧主栏：Preview，使用 `MarkdownView` 渲染 Markdown。

因此在该 URL 上看到 Markdown 源码不一定是渲染失败；要看右侧 Preview 区域。

## 6. 是否需要代码修复

本次未进行代码修改。当前问题首先是数据和触发条件不满足：该 demo 项目没有分析 job，因此不会触发自动生成链路。

如果希望这个 demo 项目也显示“正式生成”的状态，有两个后续选项：

1. 对该项目实际跑一次分析，等待 `job_completed` 触发 profile-card 自动生成。
2. 为 seed demo 数据补一组一致的 `project_space_profile_groups` 记录，但这属于数据初始化策略变更，需要另起实现任务并验证。

## 7. 闭环结论

本次诊断已闭环。结论是：`profile-card.md` 的自动生成依赖成功分析 job；当前项目没有 job，所以没有正式生成。现有文件是手工 seed 的演示 Markdown，页面预览功能本身可用。
