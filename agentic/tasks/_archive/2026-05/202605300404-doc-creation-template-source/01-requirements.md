# 01 需求分析

## 文档信息

- Task ID: 202605300404-doc-creation-template-source
- 需求标题: Doc Creation 模板来源闭环
- 日期: 2026-05-30
- 负责人: Codex
- 关联需求/工单: Workbench Doc 跨项目创作模式

## 1. 需求背景

### 1.1 业务背景

Doc Creation 工作台的核心来源分成两类：

- 代码项目来源，也就是用户选择的 codeset / project。
- 可复用模板来源，包括文档模板与图表模板，用于约束生成结构、格式和图表表达方式。

上一轮已完成项目来源选择和 plan → proposal → revision 的来源延续。本轮需要补齐模板来源，否则用户虽然能选文档模板，但生成结果和审计链路并不真正体现模板。

### 1.2 触发原因

- `/workbench/doc` 右栏已有文档模板下拉，但后端 proposal preview 没有使用模板 body。
- revision 的 `document_template_version_id` 目前在 apply 时没有写入。
- 图表模板已沉淀在 `/diagram-sets`，但 Doc Creation 还不能把它们作为创作来源。

### 1.3 当前痛点

- 用户选择模板后，看不到模板是否影响了生成。
- 过程 trace 和最终 revision 不能说明使用了哪个模板版本。
- 图表模板无法进入 Doc Creation 的计划和证据链路，违背沉淀与复用的产品理念。

## 2. 目标与非目标

### 2.1 目标

- 文档模板被选择后，生成的 preview 使用模板正文结构。
- proposal `patch_json` / `evidence_refs` 记录文档模板版本。
- apply proposal 后 revision 写入 `document_template_version_id`。
- `/workbench/doc` 支持选择图表模板来源。
- 图表模板 ID 进入 plan JSON、proposal patch/evidence 和 revision `diagram_usages`。
- plan 创建后修改模板来源时，生成建议前自动同步 active plan，并在 UI 上显示待同步状态。

### 2.2 非目标

- 不做真实 LLM 变量填充。
- 不生成真实图表 DSL，不调用 diagram renderer。
- 不新增数据库字段。
- 不实现图表模板分页搜索，只做 MVP 级列表选择。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 创作目标、操作意图、语言、文档模板、图表模板、项目来源。
- 系统输入: `document_template_versions`、`diagram_sets`、`doc_creation_plans.plan_json`。
- 依赖输入: 现有 `/doc-creation/templates` 与 `/diagrams` API。

### 3.2 输出

- 页面/接口输出: 当前计划摘要显示模板来源；preview 显示模板结构与来源范围。
- 数据输出: proposal patch/evidence、revision template/diagram metadata。
- 日志/指标输出: 无新增指标。

## 4. 影响范围

### 4.1 涉及模块

- 后端 `pkg/api/doccreation`
- 前端 `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 前端 API 类型 `web/app/src/lib/api.ts`

### 4.2 涉及接口

- `POST /doc-creation/plans`
- `PATCH /doc-creation/plans/:id`
- `POST /doc-creation/plans/:id/generate`
- `POST /doc-creation/proposals/:id/apply`
- `GET /doc-creation/templates`
- `GET /diagrams`

### 4.3 涉及配置

- 无。

### 4.4 涉及数据/存储

- `doc_creation_plans.plan_json` 增加 `diagram_set_ids`。
- `document_change_proposals.patch_json` 增加模板和图表来源字段。
- `document_change_proposals.evidence_refs` 增加 template / diagram_set 引用。
- `document_revisions.document_template_version_id` 和 `diagram_usages` 写入来源。

### 4.5 涉及部署/运维

- 无 migration。
- 无生产配置变更。

## 5. 约束条件

- 技术约束: 只能复用已有表和 API，不新增 schema。
- 时间约束: 以 MVP 闭环为主，复杂模板变量留到后续。
- 兼容性约束: 老 plan/proposal 没有模板字段时必须按空值处理。
- 安全/权限约束: 文档模板需要重新校验可见性；图表模板按现有 `/diagrams` 可见集合处理。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 模板 body 变量复杂 | preview 变量未完全替换 | 中 | MVP 只替换 `{{title}}` / `{{goal}}`，保留其它变量 |
| 图表模板很多 | UI 列表过长 | 中 | 先限制前 100 条，后续加搜索分页 |
| 老 proposal 无模板字段 | apply 后 revision 丢模板 | 中 | apply 时回退读取关联 plan |
| 选择后未同步 plan | 用户误解模板已生效 | 中 | 显示待同步，并在生成前 PATCH plan |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 文档模板参与 preview | 选择模板后生成 preview 含模板正文标题和模板来源说明 |
| AC-2 | 文档模板可审计 | proposal patch/evidence 和 revision `document_template_version_id` 含模板版本 |
| AC-3 | 图表模板可选择 | 右栏可选择 diagram set，显示已选数量和名称 |
| AC-4 | 图表模板可审计 | proposal patch/evidence 和 revision `diagram_usages` 含 diagram set ID |
| AC-5 | 生成前同步 | 创建 plan 后修改模板来源，再生成建议，最终 proposal 使用新来源 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，按 MVP 闭环实现。
- 是否存在阻塞: 无。
