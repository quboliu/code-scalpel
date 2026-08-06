# 01 需求分析

## 文档信息

- Task ID: 202606250558-doccreation-proposal-preview-source
- 需求标题: 收拢 Proposal preview source 选择
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提升 Proposal 构建路径的 Module Depth 与 Locality

## 1. 需求背景

### 1.1 业务背景

Plan 生成 Proposal 时，preview 可以来自规则 fallback，也可以来自 Doc Agent 运行结果。Doc Agent 结果还会带来 `session_id`、`generated_by=doc_creation_agent`、`agent_skill_slug` 等溯源字段，并且对非选区替换需要剥离对话式前言。

### 1.2 触发原因

`buildDocumentChangeProposal` 当前同时处理 preview 来源、agent session、patch metadata、evidence、diagram/citation 后处理和 conflict 状态。Preview 来源语义与 patch 装配混在同一个 Implementation 中，导致 Module 偏浅。

### 1.3 当前痛点

- caller 和测试只能通过庞大的 Proposal build 路径间接验证 preview source。
- `buildDocumentChangeProposal` 的 Interface 虽然只有一个 input，但 Implementation 暴露了过多规则，Depth 不够。
- 后续如果增加新的生成来源，容易继续向 `buildDocumentChangeProposal` 追加分支。

## 2. 目标与非目标

### 2.1 目标

- 引入包内私有 Module，统一决定 Proposal preview source。
- 保持规则 fallback 与 Doc Agent 结果的既有行为。
- 保持非 `replace_range` 才剥离 Doc Agent 对话式前言的规则。
- 让 `buildDocumentChangeProposal` 更聚焦于 Proposal patch 与模型装配。

### 2.2 非目标

- 不改变 Doc Agent runner Interface。
- 不改变 Proposal patch JSON schema。
- 不改变 markdown patch 生成算法。
- 不改变 HTTP/API/DTO、数据库结构或运行配置。
- 不处理前端 warning、依赖漏洞或 Node engine 告警。

## 3. 用户故事

1. 作为维护者，我希望 Proposal preview 来源选择有独立 Module，以便新增生成来源时不继续膨胀 Proposal build Implementation。
2. 作为维护者，我希望 Doc Agent session 和 generated_by metadata 与 preview 来源一起装配，以便溯源规则有更好的 Locality。
3. 作为产品使用者，我希望 Proposal 生成行为不变，尤其是 Agent preview、规则 fallback 和对话式前言剥离不回归。

## 4. 输入与输出

### 4.1 输入

- `proposalBuildInput`
- operation type
- rule-based fallback preview
- 可选 `DocAgentResult`

### 4.2 输出

- Proposal preview markdown
- 可选 agent session ID
- generated_by 字段值
- 是否携带 agent skill slug 的决策

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/proposal_build.go`
- 新增或调整 Proposal preview source 私有 Module
- `pkg/api/doccreation/service_generation_test.go`

### 5.2 涉及 Interface

- 仅新增包内私有 Interface。
- 外部 HTTP/API/DTO Interface 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- Proposal `patch_json` 字段结构保持兼容。

### 5.5 涉及部署/运维

- 本切片以 Go 层测试与 build 验证为主，不要求重新部署；如后续用户要求浏览器验证，可复用上一轮核心栈。

## 6. 约束条件

- 技术约束: 不新增 Adapter；当前没有多生成来源实现需要外部 seam。
- 兼容性约束: 既有 `GeneratePlan` 与 Proposal apply 测试继续通过。
- 行为约束: `replace_range` 不剥离对话式前言，避免破坏选区替换片段。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Agent preview 被错误覆盖 | Proposal 内容回退到规则 fallback | 中 | 保留并运行 Doc Agent runner 测试 |
| `generated_by` 或 session metadata 丢失 | trace / audit 回归 | 中 | 保留 patch metadata 测试 |
| `replace_range` 误剥离前言 | 选区替换内容被改写 | 低 | 保持 operation 判断集中在 preview source Module |
| 过度抽象 | Interface 变重 | 低 | 只做包内私有 struct/function，不引入 Adapter |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | preview source Module | `buildDocumentChangeProposal` 不再直接处理 agent session / generated_by 分支细节 | 1,2 |
| AC-2 | Agent 行为保持 | `TestGeneratePlanUsesDocAgentRunnerResult` 通过 | 2,3 |
| AC-3 | 前言剥离保持 | `TestGeneratePlanStripsDocAgentConversationalPreamble` 通过 | 3 |
| AC-4 | 相关路径不回归 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按持续重构目标推进。
- 是否存在阻塞: 无。
