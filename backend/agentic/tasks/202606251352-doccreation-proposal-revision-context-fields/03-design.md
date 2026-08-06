# 03 方案设计

## 文档信息

- Task ID: 202606251352-doccreation-proposal-revision-context-fields
- 需求标题: 收拢 Proposal Revision context 落库字段
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 深化 `proposalRevisionContext` Module。
- 让 Revision 写入侧不直接知道 context 内部字段和序列化细节。
- 保持 Proposal apply 行为和 Revision 数据不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | Interface 继续浅，字段映射分散 | 否 |
| B | 在 writer 中新增局部 helper | 改动小 | context Module 仍不拥有自己的落库规则 | 否 |
| C | 给 `proposalRevisionContext` 增加 Revision metadata 方法 | Locality 更好，调用方 Interface 更小 | 需要调整测试或增加单测 | 是 |
| D | 重构整个 Revision 写入抽象 | 可能更彻底 | 范围扩大，影响手动编辑、DLP、restore/fork | 否 |

## 3. 最终方案

### 3.1 context Module 增加方法

在 `proposal_context.go` 增加包内私有方法：

- 接收一个 `models.DocumentRevision`
- 写入 `DocumentTemplateVersionID`
- 写入 `SourceProjectIDs`
- 写入 `DiagramUsages`
- 返回更新后的 `models.DocumentRevision`

命名以实际实现为准，例如 `withRevisionMetadata`。

### 3.2 writer 调整

`writeAppliedProposalRevisionWithDB` 先构造 Proposal apply 的基础 Revision 字段，再调用 context Module 方法补齐 metadata。writer 只知道“context 能应用到 revision”，不再读取 `sourceProjectIDs` / `documentTemplateVersionID` / `diagramUsages`。

### 3.3 测试策略

- 保留并运行现有 Proposal apply tests，证明 fallback 和 Patch context 优先行为保持。
- 增加轻量单测覆盖 context method，避免未来字段迁移时漏映射。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | context 增加 Revision metadata 方法 | AFK | — | 1 | 单测 |
| S-2 | writer 改用 context Interface | AFK | S-1 | 1,2 | Proposal apply tests |
| S-3 | 后端回归与运行态验证 | AFK | S-2 | 2,3 | Go tests + health + browser smoke |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `proposal_context.go` | 增加 context 到 Revision metadata 的方法 |
| 代码 | `proposal_revision_write.go` | 改用 context 方法 |
| 测试 | Proposal apply / context tests | 覆盖行为保持 |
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
| metadata 字段漏写 | Revision provenance 丢失 | 单测 + Proposal apply 回归 | Revision fields |
| source ids 序列化变化 | DTO 输出变化 | 继续使用 `mustMarshalStrings` | `source_project_ids` |
| diagram usages 默认值变化 | 前端展示异常 | 保持 context 默认 `[]` | `diagram_usages` |

## 9. 回滚方案

### 9.1 回滚条件

- Proposal apply tests 失败。
- server 编译失败。
- 运行态 health 或浏览器冒烟失败。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建并检查后端服务。

### 9.3 回滚影响

- 回到 writer 直接读取 context 字段的实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 writer 不再直接读取 context 内部 metadata 字段。

### 10.3 冒烟验证

- 重建 `server`。
- 检查 API health。
- 真实 Chromium `/workbench/doc` console error 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 Proposal Revision context 到 applied Revision write 的包内 Interface。
- 需补充事项: 无。
