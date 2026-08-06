# 需求分析

## 背景

`pkg/api/doccreation/documents.go` 在前几轮拆出 finder、revision list、Space export 后仍有 420 行，当前混合了 Document 草稿 collection、Document CRUD、历史 Revision 恢复与 fork。`RestoreDraftToRevision` 和 `ForkDraftFromRevision` 都围绕 Revision 产生新的 Document 状态，不属于基础 CRUD implementation，继续留在 `documents.go` 会降低 Revision 行为的 locality。

## 目标

- 将 Document 历史 Revision 操作从 `documents.go` 拆入独立文件。
- 保持 `RestoreDraftToRevision` / `ForkDraftFromRevision` 的 Interface、错误语义、事务语义和数据写入行为不变。
- 让 `documents.go` 更集中于草稿 collection 与基础 Document CRUD。

## 非目标

- 不修改 Recover / Fork HTTP handler。
- 不修改 Revision 数据结构或 `change_kind`。
- 不新增 repository / adapter seam。
- 不补做产品语义变更，例如 partial revision apply、发布模型或 fork/reference 统一模型。

## 用户故事

作为维护者，我希望查看“从历史 Revision 恢复 / 分叉”的 implementation 时，可以直接进入一个围绕 revision action 命名的文件，而不是在 Document CRUD 文件中定位。

作为后续重构执行者，我希望 `documents.go` 的剩余职责更清楚，以便判断下一步是继续文件布局，还是进入更深的 Module Interface 设计。

## 输入输出

- 输入：
  - `RestoreDraftToRevision`
  - `ForkDraftFromRevision`
- 输出：新增 `pkg/api/doccreation/documents_revision_actions.go`。

## 影响范围

- `pkg/api/doccreation/documents.go`
- `pkg/api/doccreation/documents_revision_actions.go`

## 约束

- 只移动 implementation，不改对外 Interface。
- 保持同 package helper 调用，例如 `findOwnedRevisionWithDB`、`ensureCreationDraftsCollection`、`computeWordCount`。
- 必须先通过任务文档，再改代码。
- 必须执行 `doccreation` 包测试、API / agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 遗漏会导致编译失败。
- 若移动时误改事务内写入顺序，可能破坏 `current_revision_id` 或 fork 血缘字段。
- 当前直接覆盖测试较少，必须至少跑包级和更宽回归测试来兜住编译与现有行为。

## 验收标准

- `RestoreDraftToRevision` 和 `ForkDraftFromRevision` implementation 位于 `documents_revision_actions.go`。
- `documents.go` 不再包含这两个 revision action implementation。
- Go 测试、构建和空白检查通过。
