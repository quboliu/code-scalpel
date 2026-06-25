# 01 需求分析

## 文档信息

- Task ID: 202606251407-doccreation-applied-proposal-revision-mode
- 需求标题: 收拢 Applied Proposal Revision mode
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续 doccreation 重构

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 的 Proposal 被接受后会写入新的 Revision。人工确认接受和自动应用都走同一条 apply 链路，但 Revision 的 `apply_mode` 与 `change_kind` 必须按场景成对写入。

### 1.2 触发原因

上一切片收拢了 Revision body 快照。继续检查 Proposal apply 链路时发现，`applyPendingProposalWithTx` 仍接收两个裸字符串：`applyMode` 和 `changeKind`。调用方必须知道 `confirm` 应配 `agent_suggestion`，`auto` 应配 `agent_auto_apply`。

### 1.3 当前痛点

- `applyMode` 和 `changeKind` 是一个 lifecycle 概念的两个字段，但当前 Interface 暴露为两个独立字符串。
- 调用方需要记住合法组合，缺少 Locality。
- `writeAppliedProposalRevisionWithDB` 需要知道 input 中两个字段的配对关系。

## 2. 目标与非目标

### 2.1 目标

- 新增包内私有 Applied Proposal Revision mode Module，集中表达 Proposal apply 场景的 `apply_mode` 与 `change_kind`。
- 让 `applyPendingProposalWithTx` 与 `writeAppliedProposalRevisionWithDB` 接收单一 mode Interface。
- 保持人工确认接受和自动应用行为不变。
- 保持外部 HTTP Interface、DTO、数据库 schema 不变。

### 2.2 非目标

- 不重写 Proposal apply 事务流程。
- 不改手动编辑、DLP、restore/fork 的 Revision lifecycle。
- 不改变 Proposal status lifecycle。
- 不处理 npm audit、Node engine warning 或前端代码。
- 不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端仓库或清仓式 Git 清理命令。

## 3. 用户故事

1. 作为维护者，我希望 Proposal apply 的 Revision mode 是单一 Interface，以免新增 apply 场景时错配 `apply_mode` 和 `change_kind`。
2. 作为 Document 作者，我希望人工接受和自动应用 Proposal 后的 Revision 状态保持稳定。
3. 作为审计者，我希望 Proposal 产生的 Revision 能明确区分人工确认和自动应用。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 持续推进 doccreation 重构。
- 系统输入: `ApplyProposal`、`executeGeneratedProposalWithDB`、`applyPendingProposalWithTx`、Proposal apply tests。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Revision `apply_mode` 与 `change_kind` 行为保持。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- Proposal apply
- Proposal execution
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

- 技术约束: 不引入外部 seam 或 Adapter。
- 行为约束: `confirm/agent_suggestion` 与 `auto/agent_auto_apply` 必须保持。
- 范围约束: 仅处理 Proposal apply 产生 Revision 的 mode 组合。
- 安全约束: 不新增权限路径。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| mode 组合写错 | Revision 审计字段错误 | 低 | 增加 mode 单测，运行 apply / generation tests |
| 自动应用行为变化 | Plan auto apply 失效 | 低 | 保留 auto apply 测试 |
| 人工接受行为变化 | Proposal accept 回归 | 低 | 保留 ApplyProposal tests |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | mode 集中 | Proposal apply 调用方不再传两个裸字符串 | 1 |
| AC-2 | 行为保持 | 人工接受与自动应用 tests 通过 | 2,3 |
| AC-3 | 回归验证 | doccreation、相关后端测试、server 编译、运行态 health 和浏览器冒烟通过 | 2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
