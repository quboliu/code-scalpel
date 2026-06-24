# 02 现状分析

## 当前 Space 能力

- `pkg/api/space.Service` 已支持创建 Space item、更新内容、revision、CAS blob 和 tree cache invalidation。
- `ProjectSpaceItem` 已有 `SourceKind`、`SourceSessionID`、`Metadata` 字段。
- `SpaceItemResponse` 已返回 `source_session_id` 与 `metadata`。

## 当前 Workbench Doc 能力

- draft 保存在 `documents`。
- revision 保存在 `document_revisions`。
- proposal 保存在 `document_change_proposals`。
- proposal/revision 已能关联 `session_id`。

## 缺口

- `doccreation` 没有 publish API。
- Space service 的普通 `CreateItem` 会把来源标记为 manual，不能表达 Workbench Doc generated provenance。
- 前端没有从 Workbench Doc 发布到 Space 的入口。

## 影响范围

- 后端新增 API：`POST /doc-creation/drafts/:id/publish`。
- Space service 新增内部可复用的 generated markdown publish 方法。
- 前端新增基础 publish 表单。
