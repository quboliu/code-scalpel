# 01 需求分析

## 文档信息

- Task ID: 202606251340-doccreation-patch-envelope-metadata
- 需求标题: 收拢 Proposal patch envelope metadata
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续 doccreation 重构

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 的 Proposal patch envelope 承载 Proposal 的核心 metadata，包括 operation、Plan、source projects、diagram sets、generated_by、agent session、写作范式信息和 markdown patch。

### 1.2 触发原因

上一切片已把 preview / EvidenceRefs / markdown patch 的准备逻辑收拢到 `proposalPatchPreparation`，但 `proposalPatchEnvelopeInput` 仍把 metadata 字段平铺在一个输入结构里。调用方需要逐字段传递，漏传风险高。

### 1.3 当前痛点

- patch envelope 的 metadata 字段簇没有自己的 Interface。
- `proposalPatchPreparation.envelopeInput` 需要知道 envelope 所需的每个 metadata 字段。
- patch envelope 测试要重复构造平铺字段，测试噪音较大。

## 2. 目标与非目标

### 2.1 目标

- 新增内部 `proposalPatchMetadata` Module，集中表达 patch envelope metadata。
- 让 `proposalPatchEnvelopeInput` 只接收 metadata + preview/patch 内容字段。
- 保持 PatchJSON、Proposal status、PreviewMarkdown 行为不变。
- 保持外部 HTTP API、DTO、数据库 schema 不变。

### 2.2 非目标

- 不改变 patch envelope 输出字段名。
- 不改变 EvidenceRefs 生成规则。
- 不改变 Proposal apply 或 Revision write。
- 不处理前端、npm audit 或 Node engine warning。
- 不执行任何删除仓库、删除 `.git`、删除远端仓库或清仓式 Git 清理命令。

## 3. 用户故事

1. 作为维护者，我希望 patch envelope metadata 有一个集中 Interface，以便新增或调整 metadata 时不需要追逐多个字段传递点。
2. 作为 Document 作者，我希望 Proposal metadata 输出保持稳定，以便评审和接受流程不受重构影响。
3. 作为审计者，我希望 generated_by、agent session、source、diagram 和写作范式 metadata 不丢失，以便 Proposal 可追溯。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 持续推进 doccreation 重构。
- 系统输入: `proposalPatchPreparation`、Plan、template、sourceProjectIDs、diagram metadata、preview source。
- 依赖输入: `buildProposalPatchEnvelope` 和现有 patch envelope tests。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Proposal `patch_json` 行为保持。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- Proposal patch envelope
- Proposal patch preparation
- Patch envelope tests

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

- 技术约束: 不引入假想 Adapter；只收拢真实 metadata 字段簇。
- 时间约束: 本轮只做薄切片。
- 兼容性约束: PatchJSON 字段必须保持。
- 安全/权限约束: 不新增查询或权限路径。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| metadata 转换漏字段 | PatchJSON 缺字段 | 中 | 保留并调整 patch envelope metadata 测试 |
| session metadata 丢失 | agent 生成无法追溯 | 低 | 测试覆盖 agent_session_id |
| conflict 路径受影响 | conflicted Proposal preview/status 错误 | 低 | 保留 conflict envelope 测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | metadata 集中 | `proposalPatchEnvelopeInput` 使用单一 metadata 字段承载 metadata | 1 |
| AC-2 | 行为保持 | patch envelope ready/conflict tests 通过 | 2,3 |
| AC-3 | 回归验证 | doccreation、相关后端测试、server 编译、运行态 health 和浏览器冒烟通过 | 2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
