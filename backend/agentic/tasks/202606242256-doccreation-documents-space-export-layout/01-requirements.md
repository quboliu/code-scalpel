# 需求分析

## 背景

`pkg/api/doccreation/documents.go` 仍然承载 Document 创建、读取、更新、恢复、分叉、Export to Space、Revision 查询和底层查找 helper。其中文档归入 Codeset Space 的 implementation 目前以历史方法名 `PublishDraftToSpace` 放在 `documents.go` 中，但领域语境已明确该行为 canonical 命名为 **Export to Space**，并且它与私有资产发布到 Market 的 **Publish** 不同。

## 目标

- 将 `PublishDraftToSpace` implementation 从 `documents.go` 拆入 `documents_space_export.go`。
- 保持方法名、签名、行为、错误语义和测试期望不变。
- 降低 `documents.go` 的职责密度，让 Export to Space 行为和 `service_space_export_test.go` 更具 locality。

## 非目标

- 不重命名 public method `PublishDraftToSpace`，避免扩大 handler / 前端契约影响。
- 不修改 `SpacePublisher` Interface 或 adapter。
- 不修改 `PublishDraftRequest` / `PublishDraftResponse` DTO。
- 不修改 Project Space、Document、Revision 或 Proposal 数据结构。
- 不改 Export to Space 业务逻辑。

## 用户故事

作为维护者，我希望修改 Workbench Document 归入 Codeset Space 的逻辑时，可以直接打开 `documents_space_export.go` 和 `service_space_export_test.go`，不用在 `documents.go` 的多种 Document 行为之间跳转。

作为后续重构执行者，我希望 `documents.go` 逐步只保留 Document lifecycle 主路径，把跨 Module 行为独立成更清晰的文件切片。

## 输入输出

- 输入：`pkg/api/doccreation/documents.go` 中的 `PublishDraftToSpace`。
- 输出：新增 `pkg/api/doccreation/documents_space_export.go`。

## 影响范围

- `pkg/api/doccreation/documents.go`
- `pkg/api/doccreation/documents_space_export.go`

## 约束

- 只移动代码，不改 production Interface 或 implementation 逻辑。
- 历史代码标识符 `PublishDraftToSpace` 保留；新文档用 canonical 词 **Export to Space**。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 不完整会导致编译失败。
- 从 `documents.go` 移出后，如未清理 `context` / `time` imports 会导致编译失败。
- 若误改 Export to Space 的 metadata / provenance 逻辑，会破坏 `service_space_export_test.go` 的行为契约。

## 验收标准

- `PublishDraftToSpace` 位于 `documents_space_export.go`。
- `documents.go` 不再包含 `PublishDraftToSpace` implementation。
- 相关验证命令通过。
