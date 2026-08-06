# 方案设计

## 候选方案

### 方案 A：只拆出 markdown patch 文件

新增 `pkg/api/doccreation/markdown_patch.go`，移动 patch 类型、range anchor、patch 生成/解析/应用和 agent preview preamble 清洗函数。

优点：文件 locality 明确；调用点不变；现有测试直接覆盖；不新增浅 seam。

缺点：仍然保留为 `doccreation` 包内 module，没有形成外部 package。

### 方案 B：同时移动 `ApplyProposal` 事务逻辑

把 `ApplyProposal`、`applyPendingProposalWithTx`、`RejectProposal` 一并移入 `proposal_apply.go`。

优点：Proposal 应用流程更集中。

缺点：会把数据库事务、Revision 写入、source/template/diagram 元数据回填和 patch 算法混入同一变更，验证面更大。本轮不采用。

### 方案 C：抽成独立 package

把 markdown patch 提成 `pkg/api/doccreation/patch` 或内部 package。

优点：理论上 module 边界更硬。

缺点：当前 patch 逻辑依赖 `models` 常量、`templateVersionRecord`、`diagramReference`、`ErrProposalConflict`、section rendering helper 等包内语义。强行跨 package 会暴露过多内部类型，interface 变浅。本轮不采用。

## 最终方案

采用方案 A。新增 `markdown_patch.go`，移动：

- `markdownPatchFormatV1`
- markdown patch 类型与 range anchor 类型
- range anchor 解析与 splice helper
- Proposal markdown patch 生成与应用函数
- agent preview conversational preamble 清理函数
- append section / ensure section helper

保留在 `service.go`：

- `docCreationRuleStub`
- `renderProposalSectionMarkdown`
- `extractMarkdownSectionByHeading`
- markdown heading / section rendering / diagram block / evidence footnote 等渲染与证据 helper
- `ApplyProposal` 事务逻辑

## 实施切片

1. 创建任务文档。
2. 新增 `markdown_patch.go` 并移动目标函数块。
3. 从 `service.go` 删除同一函数块，同时保留 `docCreationRuleStub`。
4. `gofmt`。
5. 运行 doccreation 包测试、API/agent 相关测试、server build 与 diff 检查。
6. 补验证和交付文档，提交并推送。

## 接口 / 数据结构变更

无。

## 兼容性

- `patch_json.markdown_patch` 格式不变。
- `ApplyProposal` 仍整体原子应用 Proposal。
- 旧 Proposal 没有 `markdown_patch` 时，仍回退 `previewMarkdown`。
- 包内测试和调用点不需要改名。

## 回滚方案

如验证失败，将 `markdown_patch.go` 中移动的代码块移回 `service.go`，删除 `markdown_patch.go`，并恢复 `const` 块。没有数据和接口变更，回滚只影响文件布局。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/markdown_patch.go`
- `rg` 确认 patch 类型与核心函数位于 `markdown_patch.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
