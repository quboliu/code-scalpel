# 现状分析

## 关键现状

- `models.Document` 只有 `created_by`，owner 语义由 `document_collections.owner_id` 间接承担。
- `models.DocumentCollection` 持有 `visibility`，与 ADR 0019 的「collection 纯组织层」冲突。
- doccollection 中 `findOwnedDocument`、发布/下架、Studio 列表仍使用 `created_by` 和 collection owner 双重判定。
- doccreation 中 source documents、paradigm bound documents、proposal owner 查询仍通过 `document_collections` JOIN 判定 owner。

## 风险

- 迁移必须保持行数与公开文档集合不变。
- 新旧测试手写 sqlite DDL 需要同步字段，否则服务层写入会失败。
- `DocumentCollaborator` 的可读/可编辑行为必须保留。
