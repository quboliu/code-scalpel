# 03 方案设计

## 文档信息

- Task ID: 202606251359-doccreation-revision-body-snapshot
- 需求标题: 收拢 Revision body 快照与 Document 更新规则
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 深化 Document Revision body Module。
- 降低调用方对 `MarkdownSnapshot` / `ContentSnapshot` / document update map 的重复认知。
- 保持 Document 与 Revision 数据行为不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | 调用方继续重复正文更新规则 | 否 |
| B | 只抽 `documentBodyUpdates` helper | 改动最小 | 只收拢 update map，不收拢 Revision snapshot | 否 |
| C | 新增 `documentRevisionBody` Module | 同时表达 snapshot 与 document updates，Depth 更好 | 需要调整多个调用点 | 是 |
| D | 改造 `createCurrentRevisionWithDB` 入参 | Interface 更彻底 | 影响所有 Revision 创建路径，范围过大 | 否 |

## 3. 最终方案

### 3.1 `documentRevisionBody` Module

新增包内私有结构，表达：

- markdown snapshot
- content snapshot
- 是否把 content 写回 Document 当前行

提供方法：

- 把 body 写入 `models.DocumentRevision`。
- 生成 Document body updates，可合并额外字段，例如 title。

### 3.2 两类构造

- 常规正文变更：Revision snapshot 和 Document 当前 body 同步写入 markdown/content/word_count。
- markdown-only 变更：Revision snapshot 记录当前 content，但 Document updates 只写 markdown/word_count。

### 3.3 调用方调整

以下路径改用 `documentRevisionBody`：

- `UpdateDocument`
- `createDocumentInTx`
- `writeAppliedProposalRevisionWithDB`
- `RestoreDraftToRevision`
- `ForkDraftFromRevision`
- DLP apply

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 Revision body Module | AFK | — | 1 | 单测 |
| S-2 | 迁移主要正文写入调用方 | AFK | S-1 | 1,2,3 | doccreation tests |
| S-3 | 后端回归与运行态验证 | AFK | S-2 | 2,3 | Go tests + health + browser smoke |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `documents_revisions.go` | 新增 `documentRevisionBody` |
| 代码 | Document / Proposal / Revision / DLP 写入路径 | 改用 body Module |
| 测试 | `documents_revisions_test.go` | 增加 body Module 单测 |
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
| content update 策略变化 | Document content 字段被误写或漏写 | markdown-only 单测 + DLP 回归 | Document content |
| word_count 漏更新 | 列表数字错误 | Module 单测 +现有 apply tests | `word_count` |
| Revision snapshot 漏字段 | Revision 历史不完整 | service tests | Revision fields |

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

- 回到各调用方手写 snapshot 与 update map。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查主要正文写入路径是否复用 `documentRevisionBody`。

### 10.3 冒烟验证

- 重建 `server`。
- 检查 API health。
- 真实 Chromium `/workbench/doc` console error 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 doccreation 包内 Revision body 快照与 Document body update 规则。
- 需补充事项: 无。
