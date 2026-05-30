# 02-current-state

任务：`202605301205-workbench-doc-stage8-collaboration-permissions`

## 当前实现

- `DocumentCollaborator` model 已存在，字段包含 `document_id`、`user_id`、`role`。
- Doc Creation service 的 `findOwnedDocument` / `findOwnedProposal` 通过 document collection owner 校验。
- `ListDocuments` 只列 owner 的 `creation-drafts` collection。
- 前端 Workbench Doc 无 collaborator 管理 UI。

## 缺口

- collaborator model 没有 API。
- collaborator 不能访问 shared draft。
- update/plan/proposal apply 没有按 role 分级。
- 没有 owner-only collaborator 管理测试。
