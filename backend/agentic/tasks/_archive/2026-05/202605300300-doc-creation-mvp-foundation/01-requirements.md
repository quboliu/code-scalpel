# 01 需求分析

## 文档信息

- Task ID: 202605300300-doc-creation-mvp-foundation
- 需求标题: Doc Creation MVP 地基开发
- 日期: 2026-05-30
- 负责人: Codex
- 关联需求/工单: https://github.com/quboliu/code-scalpel/issues/30

## 1. 需求背景

### 1.1 业务背景

PRD 已确认 `/workbench/doc` 是跨项目创作工作台，不能重复 `/doc-collections` 的资产管理职责。正式实现需要先落数据地基和 API 边界，否则前端工作台会被迫直接拼 `/documents`、`/agent`、`/skills` 等底层接口。

### 1.2 触发原因

用户要求“开始开发”。本次先交付 MVP 地基：Doc Creation 数据模型、`/doc-creation` 聚合 API、`creation-drafts` 默认草稿 collection、system document templates、document revision/proposal/plan 的最小后端闭环，以及 `skills.namespace` 和 Tack 展示。

### 1.3 当前痛点

- `documents` 没有版本链。
- 没有 `doc_creation_plans`。
- 没有 `document_change_proposals`。
- 没有 `document_templates` 一等模型。
- 没有 `/doc-creation` API。
- `skills` 没有 namespace，Tack 不能按 doc/common/code/draw/system 治理能力。

## 2. 目标与非目标

### 2.1 目标

- 新增 Doc Creation 相关 GORM 模型并接入 AutoMigrate。
- 扩展 `documents` 当前版本和 fork 来源字段。
- 扩展 `skills.namespace`，seed 时为系统技能写入 namespace。
- 新增 `/doc-creation` API，支持创建/读取/保存创作草稿、创建/确认/执行计划、创建/接受/拒绝 proposal、列出 revisions/templates。
- 自动确保每个用户的 `creation-drafts` collection。
- 启动时 seed system document templates，给创作模式提供默认模板来源。
- MVP 的 proposal 先支持 deterministic 操作：`replace_document`、`append_section`、`replace_section`。
- Tack Skills/Workflows 增加 namespace badge 和 namespace filter。

### 2.2 非目标

- 不实现完整 Workbench Doc 三栏 UI。
- 不接入真实 LLM agent 生成。
- 不实现联网搜索。
- 不实现自动发现项目。
- 不实现发布到 Space。
- 不实现 Draw 联动。
- 不实现协作者 UI。
- 不实现模板管理页。

## 3. 输入与输出

### 3.1 输入

- 用户输入: Issue #30 和 PRD 中确认的 MVP 地基需求。
- 系统输入: 当前 GORM 模型、Doc Collections API、Skill/Tack 页面。
- 依赖输入: 当前认证中间件提供的 user id。

### 3.2 输出

- 页面/接口输出: `/doc-creation` API 和 Tack namespace 展示。
- 数据输出: 新增表、字段、系统模板和系统 collection。
- 日志/指标输出: 本任务命令记录。

## 4. 影响范围

### 4.1 涉及模块

- `internal/models`
- `cmd/server/main.go`
- `internal/bootstrap/seed_skills.go`
- `internal/bootstrap/seed_doc_templates.go`
- `pkg/api/router.go`
- 新增 `pkg/api/doccreation`
- `web/app/src/lib/api.ts`
- `web/app/src/app/(dashboard)/tack/skills/page.tsx`
- `web/app/src/app/(dashboard)/tack/workflows/page.tsx`

### 4.2 涉及接口

- 新增 `/doc-creation/*`。
- 扩展 `/agent/skills` 响应字段 `namespace`。

### 4.3 涉及配置

- 无。

### 4.4 涉及数据/存储

- 新增 P 级数据库结构。
- 现有 `documents` 和 `skills` 表增加列。

### 4.5 涉及部署/运维

- 服务启动时 AutoMigrate 会创建新表和列。
- 需验证迁移和基础 API 行为。

## 5. 约束条件

- 技术约束: 遵循现有 Go/Gin/GORM 风格。
- 时间约束: 本次只做后端地基和 Tack namespace 展示，不做全 UI。
- 兼容性约束: 不破坏现有 `/documents`、`/document-collections`、`/agent/skills` 调用。
- 安全/权限约束: MVP 按 owner 私有运行；所有 `/doc-creation` 读写必须校验当前用户 owns document 或 plan。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| AutoMigrate 新增 P 级表列失败 | 服务启动失败 | 中 | 使用简单列和默认值，避免复杂外键循环 |
| Revision 写入逻辑和 documents 不一致 | 回滚和当前正文错位 | 中 | 在同一事务内写 revision 并更新 current_revision_id |
| Proposal 应用覆盖新版本 | 数据丢失 | 中 | 校验 base_revision_id，不一致标记 conflicted |
| Skill namespace 默认错误 | Tack 过滤不准 | 中 | seed 明确 namespace，模型默认 code |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 新模型迁移 | `go test` 能通过相关包编译，AutoMigrate 列表包含新模型 |
| AC-2 | 草稿创建 | `/doc-creation/documents` 创建文档并创建初始 revision |
| AC-3 | 保存 revision | `PATCH /doc-creation/documents/:id` 更新 markdown 并追加 revision |
| AC-4 | Proposal pipeline | proposal 可 apply/reject，base 过期时 conflicted |
| AC-5 | Skill namespace | Tack 能按 namespace filter 并展示 badge |
| AC-6 | System templates | `/doc-creation/templates` 有 system 模板版本来源 |
| AC-7 | 不破坏旧接口 | 现有文档/skill 类型兼容 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，按 PRD MVP 地基推进。
- 是否存在阻塞: 暂无。
