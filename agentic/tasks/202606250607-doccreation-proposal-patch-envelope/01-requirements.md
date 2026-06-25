# 01 需求分析

## 文档信息

- Task ID: 202606250607-doccreation-proposal-patch-envelope
- 需求标题: 收拢 Proposal patch envelope 装配
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提升 Proposal 构建路径的 Module Depth 与 Locality

## 1. 需求背景

### 1.1 业务背景

Plan 生成 Proposal 时，`patch_json` 不只是 markdown patch，还承载操作类型、Plan ID、源项目、写作范式版本、图集引用、命名空间、生成来源与 patch 状态。这些字段是 Proposal 后续评审、apply、Revision context、trace 与审计的关键上下文。

### 1.2 触发原因

上一轮已收拢 Proposal preview source，但 `buildDocumentChangeProposal` 仍直接手写 patch envelope map，并在主流程中穿插 template metadata、diagram usage、namespace、agent metadata、patch status 与 conflict reason。这个 Implementation 仍然让一个函数同时理解太多上下文字段。

### 1.3 当前痛点

- `buildDocumentChangeProposal` 同时承担 Proposal 业务模型装配和 patch envelope 字段细节。
- patch envelope 的字段集合没有单独 Interface，新增字段容易继续扩大主流程。
- patch status 与 markdown patch 错误处理分散在主流程中，不利于后续提炼 patch lifecycle。

## 2. 目标与非目标

### 2.1 目标

- 引入包内私有 Module，统一装配 Proposal patch envelope。
- 保持 `patch_json` schema 与既有字段不变。
- 保持 template、diagram、namespace、generated_by、agent metadata、patch status 行为不变。
- 让 `buildDocumentChangeProposal` 更像编排层，而不是字段拼装层。

### 2.2 非目标

- 不改变 markdown patch 生成算法。
- 不改变 evidence refs JSON 结构。
- 不改变 Proposal apply、Revision context 或 DTO。
- 不改变 HTTP/API、数据库 schema 或运行配置。
- 不处理前端 warning、依赖漏洞或 Node engine 告警。

## 3. 用户故事

1. 作为维护者，我希望 Proposal patch envelope 由一个 Module 统一装配，以便新增或调整 patch metadata 时有清晰 Locality。
2. 作为维护者，我希望 `buildDocumentChangeProposal` 不再手写字段 map，以便它的 Interface 更深、Implementation 更集中。
3. 作为产品使用者，我希望 Proposal 生成后的 patch 字段、写作范式、图集引用和冲突状态不发生回归。

## 4. 输入与输出

### 4.1 输入

- operation type
- Plan、写作范式记录、source project IDs、diagram references
- preview source
- evidence refs
- markdown patch 结果与错误

### 4.2 输出

- 完整 `patch_json` map
- Proposal status
- 最终 preview markdown
- 可传播的非 conflict 错误

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/proposal_build.go`
- 新增 Proposal patch envelope 私有 Module
- Proposal generation 相关测试

### 5.2 涉及 Interface

- 仅新增包内私有 Interface。
- 外部 HTTP/API/DTO Interface 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- Proposal `patch_json` 字段结构保持兼容。

### 5.5 涉及部署/运维

- 本切片以 Go 层验证为主。若后续需要运行态验证，可重建 `server` 并跑浏览器冒烟。

## 6. 约束条件

- 技术约束: 不新增外部 Adapter；当前是单一内部字段装配 Module。
- 兼容性约束: `GeneratePlan` 现有 patch metadata 测试继续通过。
- 领域约束: 模板字段继续表达写作范式版本，不把模板误建模为产品 Skill。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| patch schema 字段丢失 | Revision context / 前端读取回归 | 中 | 运行 `GeneratePlan` patch metadata 测试 |
| template metadata 类型变化 | 写作范式审计回归 | 中 | 保持 `document_template_version_no` 数字字段 |
| conflict status 变化 | 用户无法看到 Proposal 冲突 | 低 | 保持 `ErrProposalConflict` 转 conflicted 语义 |
| 过度抽象 | Interface 变重 | 低 | 只做包内私有 struct/function，不引入 Adapter |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | patch envelope Module | `buildDocumentChangeProposal` 不再直接手写完整 patch map | 1,2 |
| AC-2 | patch schema 兼容 | 既有 Plan context patch 测试通过 | 3 |
| AC-3 | agent metadata 兼容 | Doc Agent runner patch metadata 测试通过 | 3 |
| AC-4 | 相关路径不回归 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按持续重构目标推进。
- 是否存在阻塞: 无。
