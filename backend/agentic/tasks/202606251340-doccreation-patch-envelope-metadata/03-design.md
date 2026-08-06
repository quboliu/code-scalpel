# 03 方案设计

## 文档信息

- Task ID: 202606251340-doccreation-patch-envelope-metadata
- 需求标题: 收拢 Proposal patch envelope metadata
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 深化 patch envelope Module。
- 降低 metadata 字段漏传风险。
- 保持 PatchJSON 输出和 Proposal 行为不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | 字段簇继续平铺 | 否 |
| B | 只给字段排序 | 轻量 | 不改变 Interface 深度 | 否 |
| C | 新增 `proposalPatchMetadata` Module | metadata 集中，Locality 更好 | 需要调整 tests | 是 |
| D | 把 metadata 直接放入 map 再传递 | 少结构 | 类型信息更弱，测试更差 | 否 |

## 3. 最终方案

### 3.1 metadata Module

新增包内私有结构：

- `operation`
- `plan`
- `sourceProjectIDs`
- `diagramSetIDs`
- `diagramUsages`
- `template`
- `previewSource`

### 3.2 envelope input 调整

`proposalPatchEnvelopeInput` 改为：

- `metadata proposalPatchMetadata`
- `preview`
- `markdownPatch`
- `patchedPreview`
- `patchErr`

### 3.3 metadata 写入

新增 `proposalPatchMetadata.patchFields(markdownPatch)` 或等价方法，集中写入：

- operation_type
- goal
- plan_id
- source_project_ids
- diagram_set_ids
- diagram_usages
- namespace_chain
- generated_by
- generated_at
- markdown_patch
- agent session metadata
- template metadata

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 patch metadata Module | AFK | — | 1,3 | patch envelope tests |
| S-2 | 调整 preparation 到 envelope 的转换 | AFK | S-1 | 1 | doccreation tests |
| S-3 | 后端回归与运行态验证 | AFK | S-2 | 2,3 | Go tests + health + browser smoke |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Patch envelope | metadata 字段收拢 |
| 代码 | Patch preparation | 构造 metadata |
| 测试 | Patch envelope tests | 改用 metadata helper |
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
| PatchJSON metadata 漏字段 | Proposal evidence 或 session 追溯受损 | ready test 保留字段断言 | PatchJSON |
| conflict path preview/status 变化 | Diff 评审异常 | conflict test 保留 | proposalStatus / preview |
| generated_at 格式变化 | 审计字段异常 | 保持 time.RFC3339 | PatchJSON generated_at |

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

- 回到平铺 `proposalPatchEnvelopeInput`。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 envelope input 是否仅通过 metadata 字段承载 metadata。

### 10.3 冒烟验证

- 重建 `server`。
- 检查 API health。
- 真实 Chromium `/workbench/doc` console error 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 doccreation patch envelope 内部 Interface。
- 需补充事项: 无。
