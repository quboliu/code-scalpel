# 03 方案设计

## 文档信息

- Task ID: 202606251316-doccreation-bound-paradigm-generation
- 需求标题: 统一 Plan generation 的绑定写作范式选择
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 深化写作范式选择 Module。
- 统一 agent request 与 Proposal build 的 template 来源。
- 保持外部 Interface、schema、配置不变。
- 用测试证明显式优先和绑定回退。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | 语义漂移继续存在 | 否 |
| B | 在 Proposal build 里复制绑定范式回退 | 改动小 | 复制规则，Locality 差 | 否 |
| C | 新增写作范式 resolver Module | 一个 Interface 承载优先级与权限查询 | 需要调整两个调用点 | 是 |
| D | 合并 agent request context 与 generation context | 看似统一 | 读路径和写事务路径行为不同，Module 过胖 | 否 |

## 3. 最终方案

### 3.1 写作范式 resolver Module

新增包内私有 Module：

`resolvePlanWritingParadigmWithDB(db, userID, plan, doc)`

Interface 语义：

1. 如果 Plan 显式 `DocumentTemplateVersionID` 不为空，返回该写作范式。
2. 否则如果 Document 不为空且 `BoundTemplateVersionID` 不为空，返回该绑定写作范式。
3. 否则返回 nil。
4. 所有查询继续通过 `findTemplateVersionWithDB`，保持权限规则。

### 3.2 调整调用点

- `prepareDocAgentRequestContextWithDB` 删除本地 fallback 逻辑，改调用 resolver。
- `preparePlanProposalDraftWithDB` 在拿到目标 Document 后调用 resolver，并把结果传给 `buildDocumentChangeProposal`。
- `preparePlanGenerationContextWithDB` 只负责 source projects 与 diagram refs，不再携带 template。

### 3.3 测试策略

- 保留现有 agent request 绑定范式测试。
- 新增 GeneratePlan 测试，覆盖 Plan 无显式范式、Document 有绑定范式时 Proposal patch 和 EvidenceRefs 的记录。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增写作范式 resolver Module | AFK | — | 2 | 单包测试 |
| S-2 | agent request 与 Proposal build 共用 resolver | AFK | S-1 | 1,2,3 | GeneratePlan / agent request tests |
| S-3 | 后端回归与运行态健康检查 | AFK | S-2 | 1,3 | Go tests + build + health |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 写作范式 resolver Module | 集中选择规则 |
| 代码 | Plan generation context | 不再持有 template |
| 代码 | Agent request context | 复用 resolver |
| 测试 | GeneratePlan 测试 | 覆盖绑定范式进入 Proposal metadata |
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
- 行为修正: 新 Proposal 在适用时会记录 Document 绑定写作范式 metadata，这是与 ADR 0011 对齐的补全。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 显式 Plan 范式优先级被破坏 | 用户显式选择失效 | resolver 顺序固定，保留已有测试 | Proposal patch template id |
| 绑定范式权限查询变化 | 越权或误拒 | 继续使用 `findTemplateVersionWithDB` | owner/public tests |
| 新建 Document Plan 出现 nil panic | 生成失败 | resolver 接受 nil doc | GeneratePlan create tests |

## 9. 回滚方案

### 9.1 回滚条件

- doccreation 测试失败。
- server 编译失败。
- 后端运行态 health 检查失败。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建并检查后端服务。

### 9.3 回滚影响

- 回到 agent request 独有绑定范式 fallback 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 agent request 与 Proposal build 是否共用 resolver。

### 10.3 冒烟验证

- 后端重建并检查 API health。
- 若本轮改动影响浏览器路径，再执行真实 Chromium `/workbench/doc` 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 doccreation 内部 Module 与测试。
- 需补充事项: 无。
