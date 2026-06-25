# 03 方案设计

## 文档信息

- Task ID: 202606251249-doccreation-plan-proposal-draft
- 需求标题: 收拢 Plan Proposal draft 准备与执行
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 提高 `generatePlanWithDB` 的 Depth。
- 把 Proposal draft 的 Implementation 细节集中到私有 Module。
- 把 execution 的 result 选择集中到 Proposal execution Module。
- 不引入假想 Adapter。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | flow 仍浅 | 否 |
| B | 新增 Plan Proposal draft Module | 集中 draft 组装知识，提升 Locality | 需要新增私有结构 | 是 |
| C | 引入 repository Adapter | seam 看似清晰 | 当前只有一个 Adapter，违反 one adapter = hypothetical seam | 否 |

## 3. 最终方案

### 3.1 新增 draft Module

新增包内私有 `planProposalDraft`：

- `plan`
- `doc`
- `currentRevision`
- `proposal`

新增 `preparePlanProposalDraftWithDB(tx, userID, plan, agentResult)`：

1. 准备 Plan generation context。
2. 准备 target Document。
3. 构建 Proposal。
4. 返回 draft。

### 3.2 调整 execution Module

将 execution Interface 调整为消费 draft：

- 输入：`userID` + `planProposalDraft`
- 输出：`planProposalExecutionResult`
  - `doc`
  - `currentRevision`
  - `proposal`

auto apply 后的 applied Revision 选择放入 execution Module 内部。

### 3.3 调整 flow

`generatePlanWithDB` 只保留：

1. 查 Plan。
2. 准备 draft。
3. 执行 draft。
4. 聚合返回结果。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 Plan Proposal draft Module | AFK | — | 1 | doccreation tests |
| S-2 | execution Module 改为消费 draft | AFK | S-1 | 2 | auto apply tests |
| S-3 | flow 调整为找 Plan/准备 draft/执行 draft | AFK | S-2 | 1,2,3 | GeneratePlan tests |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 新增 Plan Proposal draft 私有 Module | 收拢 draft 准备 |
| 代码 | 调整 Proposal execution 私有 Interface | 消费 draft 并返回 current Revision |
| 代码 | 简化 `generatePlanWithDB` | 降低 flow 层知识量 |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无外部 HTTP/API/DTO 变更。
- 包内私有 Interface 有调整。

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
| draft 字段漏传 | Proposal 内容缺失 | GeneratePlan context 测试 | PatchJSON / EvidenceRefs |
| current Revision 错误 | UI revision 显示不一致 | auto apply 测试 | AppliedRevisionID |
| trace persistence 漏掉 | Proposal trace 缺失 | Doc Agent result 测试 | AgentTraceEvent |

## 9. 回滚方案

### 9.1 回滚条件

- GeneratePlan 相关测试失败。
- Proposal context、auto apply 或 trace 行为不一致。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。

### 9.3 回滚影响

- 回到 `generatePlanWithDB` 直接拼装 Proposal build input 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 `generatePlanWithDB` 不再直接调用 context、target 和 build Proposal 细节。

### 10.3 冒烟验证

- 本切片不改前端、HTTP Interface、schema 或运行配置，默认不重部署。
