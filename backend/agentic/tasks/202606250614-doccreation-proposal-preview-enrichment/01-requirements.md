# 01 需求分析

## 文档信息

- Task ID: 202606250614-doccreation-proposal-preview-enrichment
- 需求标题: 收拢 Proposal preview enrichment
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提升 Proposal 构建路径的 Module Depth 与 Locality

## 1. 需求背景

### 1.1 业务背景

Proposal preview 是用户评审 AI 产物的主要内容。对于整文生成、追加章节和替换章节，preview 需要补齐图表草案块与引用脚注；但 `replace_range` 是精准选区替换片段，不能把图表块或引用脚注塞进选区内容。

### 1.2 触发原因

当前 `buildDocumentChangeProposal` 已经逐步收拢 preview source 与 patch envelope，但仍直接知道“非 `replace_range` 才补 diagram blocks 和 citation footnotes”的 enrichment 规则。这让主流程继续暴露 preview 后处理细节。

### 1.3 当前痛点

- preview enrichment 规则没有独立 Interface。
- `buildDocumentChangeProposal` 仍直接调用 diagram 与 citation helper。
- `replace_range` 的跳过规则只靠主流程注释表达，不利于后续维护。

## 2. 目标与非目标

### 2.1 目标

- 引入包内私有 Module，统一处理 Proposal preview enrichment。
- 保持非 `replace_range` 补图表块和引用脚注的行为。
- 保持 `replace_range` 原样跳过 enrichment。
- 让 `buildDocumentChangeProposal` 更接近 Proposal 编排层。

### 2.2 非目标

- 不改变 diagram block 或 citation footnote 的格式。
- 不改变 evidence refs JSON 结构。
- 不改变 markdown patch 生成算法。
- 不改变 HTTP/API/DTO、数据库 schema 或运行配置。
- 不处理前端 warning、依赖漏洞或 Node engine 告警。

## 3. 用户故事

1. 作为维护者，我希望 preview enrichment 规则有独立 Module，以便后续改引用或图表格式时有更好的 Locality。
2. 作为维护者，我希望 `replace_range` 的跳过规则由 Module Interface 表达，而不是散在主流程。
3. 作为产品使用者，我希望生成 Proposal 的图表草案、引用脚注和选区替换行为不回归。

## 4. 输入与输出

### 4.1 输入

- operation type
- preview markdown
- diagram references
- evidence refs JSON

### 4.2 输出

- enrichment 后的 preview markdown

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/proposal_build.go`
- 新增 Proposal preview enrichment 私有 Module
- Proposal / evidence 相关测试

### 5.2 涉及 Interface

- 仅新增包内私有 Interface。
- 外部 HTTP/API/DTO Interface 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- Proposal `preview_markdown` 与 `patch_json` 行为保持兼容。

### 5.5 涉及部署/运维

- 本切片以 Go 层验证为主，不要求重部署。

## 6. 约束条件

- 技术约束: 不新增 Adapter；这是内部 enrichment 规则。
- 行为约束: `replace_range` 必须保持原样跳过 diagram/citation enrichment。
- 兼容性约束: 既有 GeneratePlan 与 evidence tests 继续通过。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| `replace_range` 被误 enrichment | 选区替换污染上下文 | 中 | 新增直接测试 |
| diagram block 丢失 | Proposal preview 缺图表草案 | 中 | 新增非 range enrichment 测试 |
| citation footnote 重复 | preview 噪音或格式错乱 | 低 | 复用既有 footnote 幂等测试 |
| 过度抽象 | Interface 变重 | 低 | 只做包内私有函数和 input struct |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | preview enrichment Module | `buildDocumentChangeProposal` 不再直接调用 diagram/citation enrichment helper | 1,2 |
| AC-2 | 非 range enrichment 保持 | 直接测试确认图表块和引用脚脚注被补齐 | 3 |
| AC-3 | range 跳过保持 | 直接测试确认 `replace_range` preview 原样返回 | 2,3 |
| AC-4 | 相关路径不回归 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按持续重构目标推进。
- 是否存在阻塞: 无。
