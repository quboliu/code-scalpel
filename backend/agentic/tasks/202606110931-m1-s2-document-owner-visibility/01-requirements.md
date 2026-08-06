# 需求分析

## 背景

M1「统一资产内核」S2 需要落实 ADR 0019 的 Document owner 直挂语义：`documents` 本表持有 `owner_id` 与 `visibility`，`document_collections` 降级为纯组织层。

## 目标

- 新增 assetcore 迁移步骤 03，回填并约束 `documents.owner_id` / `documents.visibility`，删除 `document_collections.visibility`。
- 模型层同步新增 Document 字段并删除 DocumentCollection 的可见性字段。
- doccollection 与 doccreation 的 Document 鉴权改走 `documents.owner_id`，`created_by` 只保留为审计字段。
- 新建 Document 必须写 `owner_id=创建者`、`visibility=private`。
- 保持协作者 `DocumentCollaborator` 行为。

## 非目标

- 不收敛 diagram 侧、market、router、公共 `pkg/assets` Scope。
- 不改 `diagram_sets.source_kind` 相关谓词。

## 验收

- `go build ./...` 通过。
- 指定包测试通过。
- grep 证明 doccollection/doccreation 中 Document owner 鉴权无 `created_by = ?` 与 owner 语义用 collection JOIN 残留。
