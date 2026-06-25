# 01 需求分析

## 文档信息

- Task ID: 202606251352-doccreation-proposal-revision-context-fields
- 需求标题: 收拢 Proposal Revision context 落库字段
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续 doccreation 重构

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 的 Proposal 被接受后会写入新的 Revision。Revision 需要保留 source projects、写作范式版本和 diagram usages，以支撑后续追溯、列表展示和审计。

### 1.2 触发原因

上一切片已把 Proposal patch envelope metadata 收拢到 `proposalPatchMetadata`。继续沿 Proposal apply 链路检查时发现：`proposalRevisionContext` 已负责从 Proposal/Plan 解析上下文，但 `proposal_revision_write.go` 仍直接读取它的内部字段并知道这些字段如何写入 `models.DocumentRevision`。

### 1.3 当前痛点

- `proposalRevisionContext` 的 Interface 偏浅，调用方仍需要知道 `documentTemplateVersionID`、`sourceProjectIDs`、`diagramUsages` 的落库形态。
- Revision 写入 Module 同时承担事务编排、Revision 构造和 context 字段映射，Locality 不够集中。
- 如果以后 Proposal context 增加 metadata，调用方容易出现漏映射。

## 2. 目标与非目标

### 2.1 目标

- 让 `proposalRevisionContext` 自己负责把 context 写入 `models.DocumentRevision`。
- 降低 `writeAppliedProposalRevisionWithDB` 对 context 内部字段的认知负担。
- 保持 Proposal apply、Revision 字段、PatchJSON、HTTP Interface 和数据库 schema 不变。
- 保留现有 fallback 行为：Patch context 优先，缺失时回退 Plan context。

### 2.2 非目标

- 不重写 `ApplyProposal` 事务流程。
- 不改变 `createCurrentRevisionWithDB` 的 Interface。
- 不改变 Proposal status lifecycle。
- 不处理 npm audit、Node engine warning 或前端代码。
- 不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端仓库或清仓式 Git 清理命令。

## 3. 用户故事

1. 作为维护者，我希望 Proposal context 的 Revision 落库规则集中在一个 Module 中，以便新增 metadata 时只改一处。
2. 作为 Document 作者，我希望接受 Proposal 后的 Revision metadata 与现有行为一致，source/template/diagram 追溯不丢失。
3. 作为审计者，我希望 Patch context 优先于 Plan context 的规则保持稳定，以便 Revision provenance 可解释。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 持续推进 doccreation 重构。
- 系统输入: `proposalRevisionContextForProposalWithDB`、`writeAppliedProposalRevisionWithDB`、`ApplyProposal` tests。
- 依赖输入: Proposal PatchJSON、Plan context、diagram references、template validation。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Revision `source_project_ids`、`document_template_version_id`、`diagram_usages` 行为保持。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- Proposal Revision context
- Proposal Revision write
- Proposal apply tests

### 5.2 涉及 Interface

- 包内私有 Interface 调整。
- 无外部 HTTP Interface 变化。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无 schema 变更。

### 5.5 涉及部署/运维

- 仅需后端构建、测试和运行态健康检查。

## 6. 约束条件

- 技术约束: 不引入没有第二个 Adapter 的假想 seam。
- 行为约束: Revision metadata 字段值必须保持。
- 范围约束: 本轮只处理 Proposal apply 到 Revision write 的 context 字段映射。
- 安全约束: 不新增权限路径或跨 owner 读取。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| source project ids 序列化变化 | Revision provenance 错误 | 低 | 保留 apply fallback 测试 |
| template version id 丢失 | 写作范式追溯中断 | 低 | 保留 template 断言 |
| diagram usages JSON 变化 | 图集追溯缺 metadata | 低 | 保留 diagram metadata 断言 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | context 封装 | Revision 写入侧不直接读取 `proposalRevisionContext` 内部 metadata 字段 | 1 |
| AC-2 | 行为保持 | Proposal apply fallback / patch 优先测试通过 | 2,3 |
| AC-3 | 回归验证 | doccreation、相关后端测试、server 编译、运行态 health 和浏览器冒烟通过 | 2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
