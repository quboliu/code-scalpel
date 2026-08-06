# 01 需求分析

## 文档信息

- Task ID: 202606250542-doccreation-proposal-revision-context
- 需求标题: 收拢 Proposal Revision context 装配
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提升 Proposal apply 写入路径的 Module Depth 与 Locality

## 1. 需求背景

### 1.1 业务背景

Proposal 应用到 Document 后产生新 Revision。Revision 除了 markdown/content 快照，还需要记录 Proposal 上下文：源项目、写作范式版本、图集使用信息。这些上下文可来自 Proposal patch，也可 fallback 到关联 Plan。

### 1.2 触发原因

上一轮已经收拢 Proposal lifecycle 状态迁移；当前 `writeAppliedProposalRevisionWithDB` 仍直接调用三段 helper 装配 Revision context。每段 helper 自己解析 patch、自己 fallback 到 Plan，导致 caller 仍需要知道 context 的拼装细节。

### 1.3 当前痛点

- `writeAppliedProposalRevisionWithDB` 的 Interface 仍暴露 source/template/diagram 三个独立知识点。
- `sourceProjectIDsForProposalWithDB`、`templateVersionIDForProposalWithDB`、`diagramUsagesForProposalWithDB` 各自可能查询同一个 Plan，Implementation 重复。
- context precedence（patch 优先，Plan fallback）分散，不利于新增上下文类型。

## 2. 目标与非目标

### 2.1 目标

- 引入包内私有 Module，一次解析 Proposal Revision context。
- 保持 patch 优先、Plan fallback 的既有行为。
- 让 Revision 写入 caller 只消费一个 context 对象。
- 补充测试覆盖 patch context 优先级，避免后续重构反转 precedence。

### 2.2 非目标

- 不改变 Proposal patch JSON schema。
- 不调整 Plan 生成逻辑。
- 不改变 Revision 表结构。
- 不处理前端 lint、依赖漏洞或 Node engine 告警。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望 Proposal Revision context 由一个 Module 统一装配，以便 caller 不再理解 source/template/diagram 三段 fallback 规则。
2. 作为维护者，我希望 patch context 明确优先于 Plan context，以便 AI 生成的具体 Proposal 可覆盖旧 Plan 默认值。
3. 作为产品使用者，我希望应用 Proposal 后 Revision 仍记录正确的源项目、写作范式和图集使用信息，以便历史审计不回归。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 无新增输入。
- 系统输入: Proposal `PatchJSON` / `PlanID`、Plan context、可见 source project / template / diagram set。
- 依赖输入: GORM transaction、Proposal、Plan、Document Template、Diagram Set。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Revision `source_project_ids`、`document_template_version_id`、`diagram_usages` 与现有行为兼容。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/proposal_context.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- Proposal apply 相关测试。

### 5.2 涉及 Interface

- 不改变 HTTP/API/DTO Interface。
- 新增包内私有 context Interface。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- 继续写入既有 Revision context 字段。

### 5.5 涉及部署/运维

- 代码合并后重建核心运行栈并做浏览器冒烟。

## 6. 约束条件

- 技术约束: 不新增 repository Adapter；当前只有 GORM 一个 Adapter，一个 seam 没有真实变化点。
- 时间约束: 单切片完成并闭环验证。
- 兼容性约束: 既有 Proposal apply 与 GeneratePlan 测试继续通过。
- 安全/权限约束: 继续复用既有 source project / template / diagram visibility 校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| patch 与 Plan precedence 反转 | Revision 记录错误上下文 | 中 | 新增 patch context 优先级测试 |
| fallback Plan 查询语义变化 | 旧 Proposal apply 回归 | 中 | 保留 `record not found` 降级为空语义 |
| Diagram usage 序列化变化 | 前端/审计读取异常 | 低 | 复用既有 `diagramUsagesForDiagramReferences` |
| 过度抽象 | Interface 变重 | 低 | 只做包内私有 Module，不引入 Adapter |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 单一 context Module | Revision 写入 caller 只调用一次 context resolver | 1 |
| AC-2 | patch 优先级保持 | patch source/template/diagram 覆盖 Plan fallback 的测试通过 | 2 |
| AC-3 | 旧 fallback 行为保持 | 既有 Plan fallback 测试继续通过 | 3 |
| AC-4 | 运行栈可用 | Go 测试、server build、重部署和浏览器冒烟通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按已同意的持续重构目标推进。
- 是否存在阻塞: 无。
