# 01 需求分析

## 文档信息

- Task ID: 202606250619-doccreation-generate-plan-flow
- 需求标题: 收拢 GeneratePlan 事务内编排
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提升 Plan 生成 Proposal 路径的 Module Depth 与 Locality

## 1. 需求背景

### 1.1 业务背景

`GeneratePlan` 是 Doc Workbench 从 Plan 生成 Proposal 的关键入口。它需要可选调用 Doc Agent runner，然后在事务内读取 Plan、准备上下文、准备目标 Document、构建 Proposal、持久化 Proposal，并按 apply mode 可选 auto apply。

### 1.2 触发原因

前几轮已经收拢 Proposal build 内部的 preview source、patch envelope、preview enrichment 等 Module。当前公开方法 `GeneratePlan` 仍直接编排事务内多个细节步骤，导致公开入口的 Implementation 仍偏重。

### 1.3 当前痛点

- `GeneratePlan` 同时处理 agent runner、事务边界和事务内生成细节。
- 调用方只需要“执行 Plan 生成”，但 Implementation 暴露 Plan context、target Document、Proposal build、Proposal execution 四个内部步骤。
- 后续继续重构 Plan generation 时缺少一个聚合的内部 Seam。

## 2. 目标与非目标

### 2.1 目标

- 引入包内私有 Module，收拢事务内 Plan generation flow。
- 让公开 `GeneratePlan` 聚焦 agent runner 与 transaction boundary。
- 保持 Plan status、target document、Proposal、Revision、trace 行为不变。
- 继续复用现有 Plan context、target Document、Proposal build 和 execution Module。

### 2.2 非目标

- 不改变 Doc Agent runner Interface。
- 不改变 Plan / Proposal / Revision 数据结构。
- 不改变 HTTP/API/DTO。
- 不改变 auto apply 行为。
- 不处理前端 warning、依赖漏洞或 Node engine 告警。

## 3. 用户故事

1. 作为维护者，我希望 `GeneratePlan` 只暴露高层流程，以便后续修改事务内细节时有更好的 Locality。
2. 作为维护者，我希望 Plan generation flow 有独立 Interface，以便测试和后续重构可以围绕该 Seam 继续推进。
3. 作为产品使用者，我希望生成 Proposal、创建目标 Document、auto apply 和 trace 持久化行为不回归。

## 4. 输入与输出

### 4.1 输入

- user ID
- plan ID
- 可选 Doc Agent result
- GORM transaction

### 4.2 输出

- executed Plan
- target Document
- current Revision
- generated Proposal

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/plans_generation.go`
- 新增 Plan generation flow 私有 Module
- `pkg/api/doccreation/service_generation_test.go`

### 5.2 涉及 Interface

- 仅新增包内私有 Interface。
- 外部 HTTP/API/DTO Interface 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- 继续写入既有 Plan、Document、Revision、Proposal、Trace 数据。

### 5.5 涉及部署/运维

- 初始切片以 Go 层验证为主。
- 用户追加要求后，需要重建并重启核心服务，通过真实浏览器确认主要页面仍可用。

## 6. 约束条件

- 技术约束: 不引入 repository Adapter；当前仍是同一 GORM transaction。
- 行为约束: 事务内任何错误仍应整体回滚。
- 兼容性约束: 既有 GeneratePlan 测试继续通过。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| result 回填错误 | API 返回 nil 或旧 revision | 中 | 运行 GeneratePlan 全套测试 |
| auto apply current revision 丢失 | 自动应用后返回旧 revision | 中 | 既有 auto apply 测试覆盖 |
| Plan status 或 target document 未更新 | 新文档生成失败 | 中 | 既有 target document 测试覆盖 |
| 事务边界变化 | 部分写入落库 | 低 | 保持 `s.db.Transaction` 在公开方法内 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | flow Module | `GeneratePlan` 只调用一次事务内 flow Module | 1,2 |
| AC-2 | 目标 Document 行为保持 | 无 target plan 仍创建 Document 并更新 Plan | 3 |
| AC-3 | auto apply 行为保持 | auto apply 后返回 applied Revision | 3 |
| AC-4 | 相关路径不回归 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |
| AC-5 | 重新部署后浏览器冒烟 | 核心服务重新构建并重启，真实 Chromium 访问主要页面无 console error | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按持续重构目标推进。
- 是否存在阻塞: 无。
