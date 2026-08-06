# 需求分析

## 背景

`pkg/api/doccreation/documents.go` 在拆出 Export to Space 后仍包含 Document lifecycle、Revision 查询、Document finder 和 Revision finder 等多种职责。末尾的 `ListRevisions`、`findCurrentRevision*`、`findOwnedRevisionWithDB` 与 `findOwnedDocument*` / `findReadableDocument*` / `findEditableDocumentWithDB` 都是内部查询 helper，和 Document 创建、更新、恢复、分叉主路径混在一起，降低 locality。

## 目标

- 将 Revision 相关行为拆入 `documents_revisions.go`。
- 将 Document finder helper 拆入 `documents_finders.go`。
- 保持所有方法名、签名、错误语义和业务行为不变。
- 进一步降低 `documents.go` 的职责密度。

## 非目标

- 不修改 Document / Revision 的 Service Interface。
- 不修改权限判断、协作者判断或 owner/readable/editable 语义。
- 不修改数据库查询条件、排序、错误映射或 transaction 行为。
- 不移动 `createDocumentInTx`，该 helper 仍贴近 `CreateDocument` 主路径。

## 用户故事

作为维护者，我希望修改 Revision 查询或当前 Revision 读取逻辑时，可以直接打开 `documents_revisions.go`。

作为维护者，我希望修改 Document owner/readable/editable 查询规则时，可以直接打开 `documents_finders.go`，不用在 `documents.go` 的 lifecycle 行为中搜索。

## 输入输出

- 输入：
  - `ListRevisions`
  - `findCurrentRevision`
  - `findCurrentRevisionWithDB`
  - `findOwnedRevisionWithDB`
  - `findOwnedDocument`
  - `findOwnedDocumentWithDB`
  - `findReadableDocument`
  - `findReadableDocumentWithDB`
  - `findEditableDocumentWithDB`
- 输出：
  - 新增 `pkg/api/doccreation/documents_revisions.go`
  - 新增 `pkg/api/doccreation/documents_finders.go`

## 影响范围

- `pkg/api/doccreation/documents.go`
- `pkg/api/doccreation/documents_revisions.go`
- `pkg/api/doccreation/documents_finders.go`

## 约束

- 只移动代码，不改 production Interface 或 implementation 逻辑。
- 继续使用同 package 私有 helper，不新增 seam。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 不完整会导致编译失败。
- `documents.go` import 清理不完整会导致 unused import。
- 如果误改 finder 查询条件，会破坏权限和协作访问语义。

## 验收标准

- Revision 相关方法位于 `documents_revisions.go`。
- Document finder helper 位于 `documents_finders.go`。
- `documents.go` 不再包含上述 helper implementation。
- 验证命令通过。
