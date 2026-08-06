# 03 方案设计

## 文档信息

- Task ID: 202606250558-doccreation-proposal-preview-source
- 需求标题: 收拢 Proposal preview source 选择
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 将 Proposal preview source 选择从 Proposal build 主流程中抽离。
- 保持外部 Interface 与 Proposal patch schema 不变。
- 不引入假想 Adapter。
- 通过既有测试验证行为保持。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只给 `buildDocumentChangeProposal` 加注释 | 改动最小 | Depth 不提升，Locality 仍差 | 否 |
| B | 新增私有 `proposalPreviewSource` Module | Interface 小，行为集中，测试覆盖现成 | 需要少量迁移 | 是 |
| C | 引入 PreviewSource Adapter Interface | seam 明确 | 当前只有规则 fallback + 可选 agent result，没有多 Adapter 需求 | 否 |

## 3. 最终方案

### 3.1 方案说明

新增包内私有数据结构：

- `proposalPreviewSource`
  - `markdown string`
  - `generatedBy string`
  - `sessionID *uuid.UUID`

新增私有 resolver：

- `proposalPreviewSourceForBuild(input proposalBuildInput, operation string)`
  - 先生成规则 fallback preview。
  - 默认 `generatedBy=doc_creation_rule_based`。
  - 如 `agentResult` 带非空 session，则设置 session、`generatedBy=doc_creation_agent`。
  - 如 `agentResult.PreviewMarkdown` 非空，则覆盖 fallback preview；非 `replace_range` 时先剥离对话式前言。

迁移：

- `buildDocumentChangeProposal` 消费 `proposalPreviewSource`。
- patch metadata 继续写 `generated_by`、`agent_session_id`、`agent_skill_slug`。

### 3.2 选择理由

- Depth：Proposal build 主流程不再了解 preview source 的内部规则。
- Leverage：新增生成来源时可集中修改 preview source Module。
- Locality：Agent preview、session、generated_by 语义集中在一个 Implementation。
- Seam：只做内部 Seam，不新增 Adapter，符合“一个 Adapter = 假想 Seam”的原则。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 Proposal preview source Module | AFK | — | 1,2 | `rg` + doccreation 测试 |
| S-2 | 迁移 Proposal build 主流程 | AFK | S-1 | 1,2,3 | `go test -count=1 ./pkg/api/doccreation` |
| S-3 | 相关包回归验证 | AFK | S-2 | 3 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Proposal preview source 私有 Module | 收拢 preview / generated_by / session 选择 |
| 测试 | 复用既有 GeneratePlan 测试 | 覆盖 Agent preview 与前言剥离 |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无 HTTP/API/DTO 变更。

### 6.2 数据结构变更

- 无 schema 变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 是。
- 数据兼容: 是。
- 部署兼容: 是。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| preview 覆盖顺序变化 | Agent 结果不生效 | 运行 Agent runner 测试 | Proposal preview |
| session metadata 丢失 | trace 关联弱化 | 运行 patch metadata 测试 | `patch_json.agent_session_id` |
| 前言剥离误用 | Proposal 内容变化 | 保持 operation 条件 | 前言剥离测试 |

## 9. 回滚方案

### 9.1 回滚条件

- GeneratePlan / Proposal build 相关测试失败。
- patch metadata 或 preview 行为与既有测试不一致。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。

### 9.3 回滚影响

- 回到 `buildDocumentChangeProposal` 内联处理 preview source 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 preview source 规则迁移到私有 Module。

### 10.3 冒烟验证

- 本切片不改前端和运行配置，默认不重部署。
- 如后续用户要求浏览器验证，沿用上一轮核心服务重建与 Puppeteer 路径。
