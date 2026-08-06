# 02 现状分析

## 文档信息

- Task ID: 202605300347-doc-creation-source-picker
- 需求标题: Doc Creation 跨项目来源选择闭环
- 日期: 2026-05-30
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- UI: `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- API client: `web/app/src/lib/api.ts`
- Plan service: `pkg/api/doccreation/service.go`
- DTO: `pkg/api/doccreation/dto.go`
- Tests: `pkg/api/doccreation/service_test.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `workbench/doc/page.tsx` | 创作模式 UI | 是 |
| `api.ts` | 项目与 Doc Creation 类型/客户端 | 是 |
| `service.go` | 创建 plan、生成 proposal、应用 proposal | 是 |
| `service_test.go` | Doc Creation 单元测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户输入目标
  -> POST /doc-creation/plans
  -> plan.source_project_ids 当前为空数组
  -> POST /plans/:id/generate
  -> proposal.patch_json/evidence_refs 未携带来源
  -> POST /proposals/:id/apply
  -> revision.source_project_ids 当前为空数组
```

### 2.2 关键调用说明

- `api.projects.list()` 已存在，可读取当前用户项目。
- `CreatePlanRequest.SourceProjectIDs` 已存在。
- `validateSourceProjectIDs` 已校验 UUID、去重、owner/public 权限。
- `toPlanResponse` 会把 `SourceProjectIDs` 作为 JSON 返回。

## 3. 当前实现机制

### 3.1 功能行为

- UI 创建 plan 时没有传 `source_project_ids`。
- 右栏当前计划只显示 operation、language、web policy。
- Proposal preview 只说明 MVP 阶段未接检索，没有记录用户选择的来源范围。

### 3.2 关键逻辑

- `GeneratePlan` 用 `renderProposalPreview(plan, doc, operation)` 生成 deterministic proposal。
- `patch_json` 当前只写 `operation_type`、`goal`、`plan_id`、`generated_by`、`generated_at`。
- `ApplyProposal` 写 revision 时固定 `SourceProjectIDs: "[]"`。

### 3.3 已有保护/约束

- 后端已有项目权限校验，前端只需要传所选 ID。
- 未选择来源时空数组合法。

## 4. 已知问题

- 当前没有真实检索，所以来源只代表生成上下文范围，不代表已经读取项目事实。
- 右栏空间有限，项目选择不能做成大型管理视图。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Workbench Doc 右侧创作输入。
- Doc Creation 后端生成/apply pipeline。

### 5.2 相关接口

- `GET /projects`
- `POST /doc-creation/plans`
- `POST /doc-creation/plans/:id/generate`
- `POST /doc-creation/proposals/:id/apply`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `doc_creation_plans.source_project_ids`
- `document_change_proposals.patch_json`
- `document_change_proposals.evidence_refs`
- `document_revisions.source_project_ids`

## 6. 上下游影响

### 6.1 上游依赖

- 项目列表和权限模型。
- 上一切片完成的 Workbench Doc UI。

### 6.2 下游影响

- 后续真实 agent 可以读取 plan 的来源范围来做项目检索。
- 后续 trace/evidence UI 可以直接消费 proposal/revision 中的来源范围。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，只是空来源生成。
- 主要缺口: UI 多选、创建 plan 入参、proposal/revision 来源延续。
- 后续设计重点: 在不新增 API 的前提下，把来源范围接入现有闭环。
