# 03 方案设计

## 文档信息

- Task ID: 202606250614-doccreation-proposal-preview-enrichment
- 需求标题: 收拢 Proposal preview enrichment
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 新增包内私有 preview enrichment Module。
- 保持 diagram block、citation footnote 与 `replace_range` 语义不变。
- 不改变外部 Interface。
- 通过直接测试锁住 enrichment invariant。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持主流程 if 分支，只补注释 | 改动最小 | Depth 不提升，测试仍间接 | 否 |
| B | 新增 `proposalPreviewEnrichment` Module | Locality 好，Interface 小，可直接测试 | 需要迁移少量调用 | 是 |
| C | 把 diagram/citation 各自做 Adapter | seam 清晰 | 当前没有多 Adapter，属于假想 seam | 否 |

## 3. 最终方案

### 3.1 方案说明

新增包内私有数据结构：

- `proposalPreviewEnrichmentInput`
  - `operation`
  - `preview`
  - `diagramRefs`
  - `evidenceRefs`

新增 resolver：

- `enrichProposalPreview(input) string`
  - `replace_range`：直接返回 preview。
  - 其他 operation：先补 diagram blocks，再补 citation footnotes。

迁移：

- `buildDocumentChangeProposal` 调用一次 `enrichProposalPreview`。
- 删除主流程中的直接 diagram/citation helper 调用。

### 3.2 选择理由

- Depth：主流程不再学习 preview 后处理细节。
- Leverage：diagram/citation enrichment 调整集中在一处。
- Locality：`replace_range` 跳过规则由独立 Module 和测试保护。
- Seam：只做内部 Seam，不引入 Adapter。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 preview enrichment Module | AFK | — | 1,2 | 直接测试 |
| S-2 | 迁移 Proposal build 主流程 | AFK | S-1 | 1,2,3 | doccreation 测试 |
| S-3 | 相关包回归验证 | AFK | S-2 | 3 | API/agent 测试 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Proposal preview enrichment 私有 Module | 收拢 diagram/citation 后处理 |
| 测试 | 新增直接测试 | 覆盖非 range enrichment 和 range skip |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无 HTTP/API/DTO 变更。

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
| range preview 被污染 | 用户选区替换异常 | 直接测试 | `replace_range` preview |
| diagram/citation 顺序变化 | markdown preview 变化 | 保持先 diagram 后 citation | Proposal preview |
| citation 重复 | 输出噪音 | 既有幂等测试 | `引用与证据` |

## 9. 回滚方案

### 9.1 回滚条件

- Proposal preview 或 markdown patch 相关测试失败。
- `replace_range` 直接测试失败。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。

### 9.3 回滚影响

- 回到 `buildDocumentChangeProposal` 内联处理 preview enrichment 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 preview enrichment 规则迁移结果。

### 10.3 冒烟验证

- 本切片不改前端和运行配置，默认不重部署。
