# 03 方案设计

## 文档信息

- Task ID: 202606250607-doccreation-proposal-patch-envelope
- 需求标题: 收拢 Proposal patch envelope 装配
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 新增包内私有 patch envelope Module。
- 保持 Proposal patch JSON 字段完全兼容。
- 不改变 markdown patch 生成和 apply 行为。
- 不引入假想 Adapter。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保留 map 拼装，只加注释 | 改动最小 | Depth 不提升，字段知识仍散在主流程 | 否 |
| B | 新增 `proposalPatchEnvelope` Module | schema Locality 好，主流程更像编排层 | 需要迁移少量字段 | 是 |
| C | 为 patch schema 新建外部 Adapter | seam 明确 | 当前没有多 Adapter，属于假想 seam | 否 |

## 3. 最终方案

### 3.1 方案说明

新增包内私有数据结构：

- `proposalPatchEnvelopeInput`
  - `operation`
  - `plan`
  - `sourceProjectIDs`
  - `diagramSetIDs`
  - `diagramUsages`
  - `template`
  - `previewSource`
  - `markdownPatch`
  - `patchErr`

新增 resolver：

- `buildProposalPatchEnvelope(input) (map[string]any, string, error)`
  - 装配 base metadata。
  - 注入 agent session metadata。
  - 注入写作范式版本 metadata。
  - 注入 markdown patch。
  - 将 `ErrProposalConflict` 转为 `patch_status=conflicted` 与 Proposal status。
  - 非 conflict error 原样返回。

迁移：

- `buildDocumentChangeProposal` 调用 patch envelope Module。
- 保留 preview 后处理和 markdown patch builder 的顺序不变。

### 3.2 选择理由

- Depth：主流程不再学习 patch JSON 每个字段名。
- Leverage：patch schema 字段新增或调整集中在一个 Module。
- Locality：generated、template、diagram、status metadata 的 bug 集中修复。
- Seam：这是内部 Seam，不引入 Adapter。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 patch envelope Module | AFK | — | 1,2 | `rg` 检查 + 单包测试 |
| S-2 | 迁移 Proposal build 主流程 | AFK | S-1 | 1,2,3 | `go test -count=1 ./pkg/api/doccreation` |
| S-3 | 相关包回归验证 | AFK | S-2 | 3 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Proposal patch envelope 私有 Module | 收拢 patch JSON metadata 与 status |
| 测试 | 新增或复用 patch metadata 测试 | 保持 schema 和 conflict 行为 |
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
| patch metadata 丢字段 | Proposal apply context 回归 | 运行 Plan context patch 测试 | `patch_json` |
| agent metadata 丢失 | trace / audit 弱化 | 运行 Doc Agent runner 测试 | `agent_session_id` |
| conflict status 变化 | 用户评审异常 | 保持 `ErrProposalConflict` 转换逻辑 | Proposal status |

## 9. 回滚方案

### 9.1 回滚条件

- GeneratePlan / Proposal build 相关测试失败。
- patch JSON 字段与既有测试不一致。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。

### 9.3 回滚影响

- 回到 `buildDocumentChangeProposal` 内联手写 patch map 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 patch envelope 字段迁移结果。

### 10.3 冒烟验证

- 本切片不改前端和运行配置，默认不重部署。
- 如本轮末尾需要运行态确认，可重建 `server` 并用 Puppeteer 做轻量浏览器冒烟。
