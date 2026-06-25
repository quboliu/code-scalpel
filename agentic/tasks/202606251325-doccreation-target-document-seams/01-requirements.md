# 01 需求分析

## 文档信息

- Task ID: 202606251325-doccreation-target-document-seams
- 需求标题: 明确 Plan target Document 的只读与持久化 Seam
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续 doccreation 重构

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 中 Plan 可以指向已有 Document，也可以在生成时创建一个新的目标 Document。生成前，Doc Agent request 需要一个只读的目标 Document 上下文；真正 GeneratePlan 时，事务路径才允许创建 Document、写初始 Revision、更新 Plan 状态。

### 1.2 触发原因

当前 `prepareDocAgentRequestDocumentWithDB` 与 `preparePlanTargetDocumentWithDB` 都叫 prepare，但一个是只读预览，一个会写库。Interface 名称没有表达读写差异，调用者需要读 Implementation 才知道是否会创建 Document 或更新 Plan。

### 1.3 当前痛点

- 只读预览路径和持久化路径的 Seam 不清楚。
- target Document 规则散落在 `agent_request.go` 与 `plan_target_document.go`。
- 测试没有显式证明 agent request 的 create-without-target 路径不写库。

## 2. 目标与非目标

### 2.1 目标

- 把 target Document 相关逻辑收拢到同一个内部 Module。
- 用 Interface 名称明确区分只读预览与事务内持久化。
- 补测试证明只读预览路径不会创建 Document / Revision，也不会更新 Plan。
- 保持外部 HTTP API、DTO、数据库 schema 不变。

### 2.2 非目标

- 不改 GeneratePlan 的用户可见行为。
- 不改 Document 创建 schema。
- 不改前端。
- 不处理安全依赖告警。
- 不执行任何删除仓库、删除 `.git`、删除远端仓库或清仓式 Git 清理命令。

## 3. 用户故事

1. 作为维护者，我希望从 Interface 名称就能判断 target Document 路径是否写库，以便避免把只读请求误改成写请求。
2. 作为 Document 作者，我希望打开或准备 Doc Agent request 时不会提前创建草稿 Document，以便只有真正生成时才产生持久资产。
3. 作为审计者，我希望 GeneratePlan 创建目标 Document 的行为继续被保留，以便 Plan 执行后能追溯到实际 Document 和 Revision。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 持续推进 doccreation 重构。
- 系统输入: `DocCreationPlan.TargetDocumentID`、`DocCreationPlan.Status`、Document 当前 Revision。
- 依赖输入: 当前 `prepareDocAgentRequestDocumentWithDB`、`preparePlanTargetDocumentWithDB` 和相关测试。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: 只读预览路径明确不写数据；持久化路径行为保持。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- Doc Agent request context
- Plan target Document
- Plan Proposal draft
- GeneratePlan / agent request tests

### 5.2 涉及 Interface

- 包内私有 Interface 调整。
- 无外部 HTTP Interface 变化。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无 schema 变更。
- 只读路径测试会证明不新增 `documents` / `document_revisions`。

### 5.5 涉及部署/运维

- 仅需后端构建、测试和运行态健康检查。

## 6. 约束条件

- 技术约束: 不引入假想 Adapter；只提取真实存在的两个 Seam。
- 时间约束: 本轮只做薄切片。
- 兼容性约束: GeneratePlan 创建新 Document 的行为必须保持。
- 安全/权限约束: 读取已有 Document 仍通过 `findOwnedDocumentWithDB`。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 误把只读路径改成写路径 | 打开 agent request 时产生草稿 Document | 中 | 新增数据库无写入测试 |
| 持久化路径漏更新 Plan status | GeneratePlan 后 Plan 状态错误 | 低 | 保留现有 GeneratePlan 测试 |
| 迁移 tuple 返回时漏字段 | Proposal build 或 Doc Agent request 缺失 Revision | 低 | 单包和相关包测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 只读 Seam 明确 | agent request 使用 `preview` 语义的 target Document Interface | 1,2 |
| AC-2 | 持久化 Seam 明确 | GeneratePlan 使用 `materialize` 语义的 target Document Interface | 1,3 |
| AC-3 | 只读路径不写库 | 测试证明无 target Plan 准备 agent request 后不创建 Document / Revision，也不更新 Plan | 2 |
| AC-4 | 回归通过 | doccreation 测试、相关后端测试和 server 编译通过 | 1,2,3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
