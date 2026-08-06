# 01 需求分析

## 文档信息

- Task ID: 202606251316-doccreation-bound-paradigm-generation
- 需求标题: 统一 Plan generation 的绑定写作范式选择
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续 doccreation 重构

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 的 Document 可以绑定一份写作范式（Document Template Version）。ADR 0011 已定义：`documents.bound_template_version_id` 表示本文当前应遵循的范式，`DocumentRevision.document_template_version_id` 表示某次 Revision 实际使用的范式。

### 1.2 触发原因

当前 `prepareDocAgentRequestContextWithDB` 已在 Plan 没有显式范式时回退使用 Document 绑定范式；但生成 Proposal 的事务路径仍只读取 Plan 显式范式。这导致同一轮生成中，Doc Agent 的输入可能使用了绑定范式，而 Proposal patch metadata、EvidenceRefs 与后续 Revision context 没有记录该范式。

### 1.3 当前痛点

- 写作范式选择规则散落在 agent request Module 内，缺乏单一 Interface。
- Proposal build Module 调用者必须知道该从 Plan 还是 Document 找范式，Interface 偏浅。
- 生成链路的证据记录与 agent 输入存在语义漂移，降低 Locality。

## 2. 目标与非目标

### 2.1 目标

- 提出一个内部 Module，集中表达“Plan 显式写作范式优先，否则使用 Document 绑定写作范式”的规则。
- 让 agent request 和 Proposal build 共用该 Interface。
- 保持外部 HTTP API、DTO、数据库 schema 不变。
- 增加测试覆盖，证明绑定写作范式会进入 Proposal metadata 与 EvidenceRefs。

### 2.2 非目标

- 不改写作范式数据模型。
- 不调整 `/workbench/doc` 前端交互。
- 不处理 npm audit、Node engine 或 Next lint warning。
- 不拆分前后端仓库。
- 不执行任何删除仓库、删除 `.git`、删除远端仓库或清仓式 Git 清理命令。

## 3. 用户故事

1. 作为 Document 作者，我希望当 Plan 未显式选择写作范式时，系统仍遵循 Document 已绑定的写作范式，以便延续本文既有写作方法。
2. 作为维护者，我希望写作范式选择规则集中在一个 Module Interface 后面，以便后续修改优先级或兼容规则时只改一处。
3. 作为审计者，我希望 Proposal 和 Revision 能记录实际使用的写作范式，以便回看生成证据时不丢失语义来源。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进 doccreation 重构。
- 系统输入: `DocCreationPlan.DocumentTemplateVersionID`、`Document.BoundTemplateVersionID`。
- 依赖输入: ADR 0011、现有 doccreation 测试、当前数据库模型。

### 4.2 输出

- 页面/接口输出: 无 DTO 结构变化；已有生成接口返回的 Proposal 内容可能多出绑定写作范式 metadata。
- 数据输出: Proposal `patch_json` 与 `evidence_refs` 在适用时记录绑定写作范式。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- Plan generation context
- Doc Agent request context
- Proposal build
- GeneratePlan tests

### 5.2 涉及 Interface

- 包内私有 Interface 调整。
- 无外部 HTTP Interface 变化。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无 schema 变更。
- 会让新生成的 Proposal 更完整地记录绑定写作范式 metadata。

### 5.5 涉及部署/运维

- 仅需后端构建、测试和必要的运行态健康检查。

## 6. 约束条件

- 技术约束: 不引入假想 Adapter；优先使用已有 GORM 查询和 `templateVersionRecord`。
- 时间约束: 本轮只做一个可验证切片。
- 兼容性约束: Plan 显式范式必须继续优先于 Document 绑定范式。
- 安全/权限约束: 查找范式仍必须通过 `findTemplateVersionWithDB` 的 owner/public 规则。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 写作范式优先级写反 | 显式 Plan 范式被绑定范式覆盖 | 中 | 新增测试覆盖显式优先与绑定回退 |
| Proposal metadata 增加导致旧测试不适配 | 测试失败或快照漂移 | 低 | 只断言关键字段，不扩大 DTO |
| nil Document 场景处理不当 | 新建 Document Plan 出错 | 低 | Resolver 允许 nil doc 并返回 nil template |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 绑定范式回退进入生成 Proposal | Plan 无显式范式、Document 有绑定范式时，Proposal patch 和 EvidenceRefs 记录该范式 | 1,3 |
| AC-2 | 选择规则集中 | agent request 与 Proposal build 共用同一个写作范式 resolver Module | 2 |
| AC-3 | 兼容性验证 | 现有 doccreation 测试、相关后端测试和 server 编译通过 | 1,2,3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
