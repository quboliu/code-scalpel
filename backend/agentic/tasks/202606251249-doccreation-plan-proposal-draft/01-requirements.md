# 01 需求分析

## 文档信息

- Task ID: 202606251249-doccreation-plan-proposal-draft
- 需求标题: 收拢 Plan Proposal draft 准备与执行
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提高 Plan 生成 Proposal 路径的 Module Depth 与 Locality

## 1. 需求背景

`GeneratePlan` 已在上一切片收敛为 Doc Agent runner 与 transaction boundary，事务内 flow 也已进入 `generatePlanWithDB`。但该 flow 仍直接认识 Plan generation context、target Document、Proposal build input 与 Proposal execution 的字段拼装。

## 2. 目标与非目标

### 2.1 目标

- 新增包内私有 Plan Proposal draft Module，收拢 Proposal 生成前的上下文准备、目标 Document 准备和 Proposal build。
- 让 Proposal execution Module 直接消费 draft，并在内部处理 auto apply 后的 current Revision 选择。
- 让 `generatePlanWithDB` 保持更小 Interface：找 Plan、准备 draft、执行 draft。
- 保持公开 `GeneratePlan` 签名和行为不变。

### 2.2 非目标

- 不改变 Doc Agent runner Interface。
- 不改变 HTTP/API/DTO。
- 不改变 Plan / Document / Revision / Proposal schema。
- 不改变 auto apply 行为。
- 不处理前端 warning、依赖漏洞或 Node engine 告警。

## 3. 用户故事

1. 作为维护者，我希望 `generatePlanWithDB` 不再直接拼装 `proposalBuildInput`，以便 Proposal draft 的知识集中在一个 Module。
2. 作为维护者，我希望 auto apply 后的 current Revision 选择集中在 execution Module，减少 flow 层必须知道的细节。
3. 作为产品使用者，我希望 Plan 生成 Proposal、创建目标 Document、auto apply、trace 持久化行为不回归。

## 4. 输入与输出

### 4.1 输入

- user ID
- Plan
- 可选 Doc Agent result
- GORM transaction

### 4.2 输出

- executed Plan
- target Document
- current Revision
- generated Proposal

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/plans_generation_flow.go`
- `pkg/api/doccreation/proposal_execution.go`
- 新增 Plan Proposal draft 私有 Module
- `pkg/api/doccreation/service_generation_test.go`

### 5.2 涉及 Interface

- 仅调整包内私有 Interface。
- 外部 HTTP/API/DTO Interface 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- 继续写入既有 Plan、Document、Revision、Proposal、Trace 数据。

### 5.5 涉及部署/运维

- 本切片是 Go 后端包内重构，默认以测试和编译验证为主。

## 6. 约束条件

- 不引入 repository Adapter；当前没有第二个 Adapter，新增 seam 仅保持包内私有。
- 事务边界仍由 `GeneratePlan` 持有，事务内错误必须整体回滚。
- 旧测试必须继续覆盖目标 Document、auto apply、context、Doc Agent result 与 trace。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| draft result 字段迁移错误 | 返回错误 Document 或 Revision | 中 | 运行 GeneratePlan 全套测试 |
| auto apply current Revision 选择错误 | UI 拿到旧 Revision | 中 | 既有 auto apply 测试覆盖 |
| Proposal context 丢失 | patch/evidence refs 缺字段 | 中 | 既有 context 测试覆盖 |
| trace 持久化漏掉 | Proposal 无 trace graph | 低 | 既有 Doc Agent result 测试覆盖 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | draft Module | `generatePlanWithDB` 不再直接调用 context、target 和 build Proposal 细节 | 1 |
| AC-2 | execution Module | auto apply 后的 current Revision 选择在 execution Module 内完成 | 2 |
| AC-3 | 行为保持 | GeneratePlan 相关测试全部通过 | 3 |
| AC-4 | 相关包不回归 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按持续重构目标推进。
- 是否存在阻塞: 无。
