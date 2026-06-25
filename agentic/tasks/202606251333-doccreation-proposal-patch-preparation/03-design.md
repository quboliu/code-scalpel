# 03 方案设计

## 文档信息

- Task ID: 202606251333-doccreation-proposal-patch-preparation
- 需求标题: 收拢 Proposal patch preparation
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 深化 Proposal build Module。
- 集中 preview / evidence / markdown patch / envelope input 的准备逻辑。
- 保持外部 Interface、schema 和行为不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | 主流程继续浅 | 否 |
| B | 只拆 diagram metadata helper | 改动小 | preview/patch/envelope 顺序仍散 | 否 |
| C | 新增 `proposalPatchPreparation` Module | 集中 patch preparation，主流程更深 | 需要新增内部结构 | 是 |
| D | 合并 patch envelope 和 markdown patch 逻辑 | 更集中 | Module 过胖，混淆 patch 构造和 envelope 包装 | 否 |

## 3. 最终方案

### 3.1 proposalPatchPreparation

新增包内私有结构：

- `operation`
- `diagramSetIDs`
- `diagramUsages`
- `previewSource`
- `preview`
- `markdownPatch`
- `patchedPreview`
- `patchErr`
- `evidenceRefs`

新增 `prepareProposalPatch(input proposalBuildInput)`：

1. 计算 operation。
2. 计算 diagram ids/usages。
3. 选择 preview source。
4. 生成 EvidenceRefs。
5. enrich preview。
6. 构造 markdown patch。

### 3.2 envelope input 转换

给 `proposalPatchPreparation` 增加内部方法，生成 `proposalPatchEnvelopeInput`。

`buildDocumentChangeProposal` 只做：

1. prepare Proposal patch。
2. build patch envelope。
3. 构造 `models.DocumentChangeProposal`。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 Proposal patch preparation Module | AFK | — | 1 | 单包测试 |
| S-2 | 调整 Proposal build 主流程消费 preparation | AFK | S-1 | 1,2,3 | GeneratePlan / patch tests |
| S-3 | 后端回归与运行态验证 | AFK | S-2 | 2,3 | Go tests + health + browser smoke |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Proposal build | 主流程改为消费 patch preparation |
| 代码 | Proposal patch preparation | 新增内部结构和转换方法 |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无外部 HTTP/API/DTO 变更。
- 包内私有 Interface 调整。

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
| patch envelope input 漏字段 | PatchJSON metadata 缺失 | 保留 GeneratePlan plan context test | PatchJSON assertions |
| EvidenceRefs 未回填 Proposal | Proposal 证据丢失 | 保留 evidence assertions | EvidenceRefs |
| preview source session 丢失 | agent session 追溯断裂 | 保留 agent runner test | `session_id` / generated_by |

## 9. 回滚方案

### 9.1 回滚条件

- doccreation 测试失败。
- server 编译失败。
- 运行态 health 或浏览器冒烟失败。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建并检查后端服务。

### 9.3 回滚影响

- 回到 `buildDocumentChangeProposal` 直接编排 preview/patch/envelope 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 `buildDocumentChangeProposal` 是否只消费 patch preparation 和 envelope。

### 10.3 冒烟验证

- 重建 `server`。
- 检查 API health。
- 真实 Chromium `/workbench/doc` console error 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 doccreation Proposal build 内部 Module。
- 需补充事项: 无。
