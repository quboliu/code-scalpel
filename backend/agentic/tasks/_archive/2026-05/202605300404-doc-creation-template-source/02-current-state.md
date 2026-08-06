# 02 现状分析

## 文档信息

- Task ID: 202605300404-doc-creation-template-source
- 需求标题: Doc Creation 模板来源闭环
- 日期: 2026-05-30
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- API client: `web/app/src/lib/api.ts`
- 后端 handler: `pkg/api/doccreation/handler.go`
- 后端 service: `pkg/api/doccreation/service.go`
- 数据模型: `internal/models/doc_creation.go`、`internal/models/diagram_set.go`
- 系统模板 seed: `internal/bootstrap/seed_doc_templates.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | 创作模式 UI | 是 |
| `web/app/src/lib/api.ts` | API 类型与 client | 可能 |
| `pkg/api/doccreation/service.go` | plan/proposal/apply 核心逻辑 | 是 |
| `pkg/api/doccreation/service_test.go` | service 单测 | 是 |
| `pkg/api/doccreation/dto.go` | 模板响应类型已存在 | 可能 |
| `internal/models/doc_creation.go` | 已有模板和 revision 字段 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户选择文档模板
  -> createPlan(document_template_version_id)
  -> GeneratePlan()
  -> renderProposalPreview()
  -> ApplyProposal()
  -> DocumentRevision
```

### 2.2 关键调用说明

- `CreatePlan` / `UpdatePlan` 会校验 `document_template_version_id`。
- `ListTemplates` 返回模板 body、variables schema、diagram slots。
- `GeneratePlan` 当前没有加载模板内容，也没有把模板写入 proposal patch/evidence。
- `ApplyProposal` 当前没有把模板版本写入 revision。
- `/diagrams` 已提供 diagram set 列表，但 `/workbench/doc` 没有使用。

## 3. 当前实现机制

### 3.1 功能行为

- 文档模板下拉只影响 plan 字段和 `plan_json.template_slug`。
- 图表模板没有进入 Doc Creation UI。
- revision 的 `DiagramUsages` 固定写为 `[]`。

### 3.2 关键逻辑

- `templateVersionRecord` 已包含 `BodyMarkdown`、`DiagramSlots`、`SampleContext`。
- `renderProposalPreview` 当前只生成固定占位内容。
- 上一轮已新增来源项目的 proposal patch/evidence 和 revision 延续逻辑，可复用相同模式。

### 3.3 已有保护/约束

- 文档模板可见性校验：system 或 owner。
- 图表模板 API 需要登录，但服务层 list/get 当前没有按 owner 做额外过滤。
- 老 proposal apply 已支持从 plan fallback source project IDs。

## 4. 已知问题

- 模板选择没有真正影响 preview。
- apply 后 revision 丢失 `document_template_version_id`。
- 图表模板无法作为来源被选择和审计。
- plan 后修改模板来源没有明确的待同步提示。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Doc Creation service
- Workbench Doc UI
- Diagram Set API

### 5.2 相关接口

- `GET /doc-creation/templates`
- `GET /diagrams`
- `POST /doc-creation/plans`
- `PATCH /doc-creation/plans/:id`
- `POST /doc-creation/plans/:id/generate`
- `POST /doc-creation/proposals/:id/apply`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `doc_creation_plans.document_template_version_id`
- `doc_creation_plans.plan_json`
- `document_change_proposals.patch_json`
- `document_change_proposals.evidence_refs`
- `document_revisions.document_template_version_id`
- `document_revisions.diagram_usages`
- `diagram_sets`

## 6. 上下游影响

### 6.1 上游依赖

- 系统文档模板 seed 必须存在。
- Diagram Set 列表必须可访问。

### 6.2 下游影响

- revision trace、发布、回滚和后续 agent 生成可以读取模板来源。
- 后续真实图表生成可以使用 `diagram_usages` 中的 diagram set 引用。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 模板只被保存到 plan，没有进入 preview/proposal/revision。
- 后续设计重点: 复用现有 JSON 字段补齐来源链路，不新增 schema。
