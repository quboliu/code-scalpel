# 01 需求分析

## 文档信息

- Task ID: 202606251333-doccreation-proposal-patch-preparation
- 需求标题: 收拢 Proposal patch preparation
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续 doccreation 重构

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 的 GeneratePlan 会把 Plan、Document、写作范式、图集和 Doc Agent 输出组装成 Proposal。Proposal 需要同时包含可评审 preview、markdown patch、EvidenceRefs、diagram metadata 和 patch envelope。

### 1.2 触发原因

当前 `buildDocumentChangeProposal` 直接编排 operation、diagram metadata、preview source、EvidenceRefs、preview enrichment、markdown patch 和 patch envelope。主函数承担太多中间产物顺序知识，Interface 偏浅。

### 1.3 当前痛点

- Proposal build 主函数必须知道 preview 先 enrich，再 build markdown patch，再构造 envelope。
- diagram metadata 和 EvidenceRefs 的生成散在主流程中，Locality 不够。
- 后续调整 preview/patch 关系时容易扩大对 Proposal build 主流程的影响。

## 2. 目标与非目标

### 2.1 目标

- 新增内部 Module，集中准备 Proposal patch 相关中间产物。
- 让 `buildDocumentChangeProposal` 只消费准备好的 operation、preview source、EvidenceRefs 和 patch envelope 输入。
- 保持外部 HTTP API、DTO、数据库 schema 不变。
- 保持现有 Proposal 行为不变。

### 2.2 非目标

- 不改变 markdown patch 格式。
- 不改变 EvidenceRefs 格式。
- 不改变 Doc Agent 输出清洗规则。
- 不处理前端、npm audit 或 Node engine warning。
- 不执行任何删除仓库、删除 `.git`、删除远端仓库或清仓式 Git 清理命令。

## 3. 用户故事

1. 作为维护者，我希望 Proposal build 主流程不关心 preview/patch/envelope 的内部拼装顺序，以便后续修改 patch 逻辑时只改一个 Module。
2. 作为 Document 作者，我希望生成出来的 Proposal 行为保持一致，以便重构不影响评审和接受流程。
3. 作为审计者，我希望 EvidenceRefs、diagram metadata 和 generated_by 继续完整记录，以便 Proposal 历史可追溯。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 持续推进 doccreation 重构。
- 系统输入: `proposalBuildInput`、Plan、Document、template、diagram refs、Doc Agent result。
- 依赖输入: 现有 `proposal_preview_source`、`proposal_preview_enrichment`、`markdown_patch`、`proposal_patch_envelope`。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Proposal `patch_json`、`preview_markdown`、`evidence_refs` 行为保持。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- Proposal build
- Proposal preview source
- Proposal preview enrichment
- Proposal patch envelope
- GeneratePlan tests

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

- 技术约束: 不引入假想 Adapter；只收拢真实共同变化的 preview/patch/envelope 编排。
- 时间约束: 本轮只做薄切片。
- 兼容性约束: Proposal status、PatchJSON、PreviewMarkdown、EvidenceRefs 保持现有行为。
- 安全/权限约束: 不新增查询或权限路径。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| patchErr 处理顺序变化 | conflicted Proposal 行为变化 | 中 | 保持 `buildProposalPatchEnvelope` 处理 ErrProposalConflict |
| preview enrichment 顺序变化 | 引用脚注或 diagram block 丢失 | 中 | 保留 enrichment tests 和 GeneratePlan context tests |
| session metadata 丢失 | agent 生成 Proposal 无法追溯 | 低 | 保留 agent runner tests |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Proposal patch preparation 集中 | 主流程调用单一内部 Module 取得 patch preparation 结果 | 1 |
| AC-2 | 行为保持 | doccreation 测试全部通过，Proposal metadata tests 不变 | 2,3 |
| AC-3 | 回归验证 | 相关后端包测试、server 编译、运行态 health 和浏览器冒烟通过 | 2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
