# 现状分析

## 文档信息

- Task ID: 202605220558-space-launch-hardening
- 日期: 2026-05-22

## 当前功能实现位置

- Space 模型：`internal/models/project_space.go`
- Space API：`pkg/api/space/`
- API 装配与自动触发：`pkg/api/router.go`
- profile-card 落盘：`pkg/agent/space_profile.go`
- Space 页面：`web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`
- Overview 展示：`web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- 系统 skill：`internal/bootstrap/seed_skills.go`

## 关键代码路径

1. Worker 完成分析任务后调用 `NotifyJobCompleted`。
2. API `StartBackgroundTasks` 监听 `job_completed`。
3. `triggerProfileCardGeneration` 创建 `ProjectSpaceProfileJob` 并调用 `RunSkill`。
4. Agent strategy 成功后 `persistProjectProfileCard` 写入 Space revision。
5. Overview 调用 `/projects/:id/space/profile-card` 读取当前语言 profile-card。
6. Space 页面调用 `/projects/:id/space/tree` 和 `/content` 展示和编辑文件。

## 已知问题证据

### Agent 测试失败

已执行：

```bash
/usr/local/go/bin/go test ./pkg/agent
```

失败症状：

```text
SQL logic error: table skills has no column named project_id
```

该错误出现在测试初始化插入 `models.Skill` 时，说明测试手写 SQLite schema 已落后于当前 `Skill` 模型。

### 图片能力未完整闭环

当前 `CreateItem` 只接受 JSON 文本内容，虽然模型有 `image/svg/png/jpeg` 类型推断，但前端没有上传入口，PNG/JPEG 无法产生可预览内容。

### 生成失败状态不完整

当前 Agent 成功时会落盘 profile-card，但失败时没有统一更新 `project_space_profile_jobs` 和 `project_space_profile_groups`，用户可能只看到 generating。

## 相关模块、接口、配置、表结构

- 新增表仍由 GORM AutoMigrate 创建，开发阶段无历史数据迁移压力。
- Space API 已使用项目 owner 写权限和公开项目读权限。
- `project_profile_card` skill 已进入系统 skills 表，会在 Workbench workflow 列表中出现。

## 可能受影响上下游

- Agent 测试与 Skill 模型一致性。
- Overview 首屏请求数量。
- Space 页面上传文件大小和数据库存储压力。
- 自动生成任务失败后的用户反馈。
