# 02 现状分析

## 文档信息

- Task ID: 202605300300-doc-creation-mvp-foundation
- 需求标题: Doc Creation MVP 地基开发
- 日期: 2026-05-30
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- AutoMigrate: `cmd/server/main.go`
- API router: `pkg/api/router.go`
- Document 模型: `internal/models/document.go`
- Skill 模型: `internal/models/skill.go`
- Skill seed: `internal/bootstrap/seed_skills.go`
- System document template seed: 本次新增 `internal/bootstrap/seed_doc_templates.go`
- Doc Collections routes: `pkg/api/doccollection`
- Tack Skills/Workflows: `web/app/src/app/(dashboard)/tack/*`
- 前端 API 类型: `web/app/src/lib/api.ts`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `internal/models/document.go` | documents 当前模型 | 是 |
| `internal/models/skill.go` | skills 当前模型 | 是 |
| `cmd/server/main.go` | AutoMigrate 模型列表 | 是 |
| `pkg/api/router.go` | handler/service 注册 | 是 |
| `internal/bootstrap/seed_skills.go` | 系统 skill seed | 是 |
| `internal/bootstrap/seed_doc_templates.go` | 系统文档模板 seed | 是 |
| `web/app/src/app/(dashboard)/tack/skills/page.tsx` | Tack freeform skill 展示 | 是 |
| `web/app/src/app/(dashboard)/tack/workflows/page.tsx` | Tack strategy skill 展示 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
当前创建文档
  -> POST /document-collections/:id/documents
  -> documents

当前编辑文档
  -> PATCH /documents/:id
  -> documents.markdown 覆盖

当前 Tack
  -> GET /agent/skills
  -> 前端按 execution_mode 分 skills/workflows
```

### 2.2 关键调用说明

- `doccollection.Service.CreateDocument` 只写 `documents`，没有 revision。
- `doccollection.Service.UpdateDocument` 直接覆盖文档字段。
- `skills` 表没有 namespace；Tack 只展示 category。
- `AutoMigrate` 已集中注册模型，新增模型需加入列表。
- 系统文档模板没有一等 seed 入口，本次需新增独立 bootstrap。

## 3. 当前实现机制

### 3.1 功能行为

- 文档资产可 CRUD，但没有创作计划、proposal 和版本。
- Tag、pin、auto-tag、extraction 是 Doc Collections 的资产增强能力。
- Tack 只读展示 skill/workflow，未提供 namespace 治理。

### 3.2 关键逻辑

- Document ownership 通过 collection owner 校验。
- DocumentCollection slug 在 owner 范围唯一。
- System skills 在 boot 时 refresh，visibility != system 的用户 skill 不覆盖。

### 3.3 已有保护/约束

- Document collection owner 校验已存在，可复用相同边界。
- Skill seed 有 upsert system skill 的集中路径。
- Agent sessions 可关联 skill，但本次不接真实 agent。

## 4. 已知问题

- 新增字段 `skills.namespace` 需要处理旧数据默认值。
- 新增 `documents.current_revision_id` 和 `document_revisions.document_id` 存在逻辑循环，设计上避免强外键循环。
- Doc Creation API 不能把未确认的 plan 直接写为文档。
- Proposal apply 必须校验 base revision。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- GORM 模型。
- Gin handler/service。
- Skill seed 和 Tack UI。

### 5.2 相关接口

- 新增 `/doc-creation`。
- 扩展 `/agent/skills` 响应自然带出 namespace。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `documents`
- `document_collections`
- `skills`
- 新增 `document_revisions`、`document_change_proposals`、`doc_creation_plans`、`document_templates`、`document_template_versions`、`document_collaborators`

## 6. 上下游影响

### 6.1 上游依赖

- 前端 Workbench Doc 后续会调用 `/doc-creation`。
- Tack 继续调用 `/agent/skills`。

### 6.2 下游影响

- Doc Collections 仍可读取 `documents` 当前正文。
- 旧文档没有 current revision 时，Doc Creation 可在首次保存时建立 revision。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 模型、API、namespace。
- 后续设计重点: 先建立事务一致的 document + revision + proposal 后端闭环。
