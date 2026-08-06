# 02 现状分析（一手复核）

## live DB invariant
- documents 中 created_by ≠ collection.owner_id 的行数 = 0（47 docs）。
- document_collaborators 表为空（0 行）。
→ created_by 与 collection.owner 当前恒等；collaborator 路径有代码无数据。

## 模型
- Document：created_by uuid（非空）、collection_id→DocumentCollection.owner_id；**无独立 visibility**（继承 collection + published_revision_id 指针）。
- DocumentCollection：owner_id、visibility(private/public)。
- DocumentCollaborator：document_id+user_id+role(viewer/commenter/editor/owner)。

## 鉴权站点（created_by 参与）
- 双查（created_by AND collection.owner）：doccollection/service.go:321、1276；doccreation/paradigm.go:88、360；label/service.go:282。
- 仅 created_by（doc 单表，created_by 充当去规范化 doc 属主）：doccollection/service.go:1250；publish_service.go:34、62、81（另 90 行查 collection.owner）。
- 仅 collection.owner（已对齐权威）：doccreation/service.go:2318-2319、2338-2340。
- collaborator 兼容：doccollection/service.go:1276；doccreation/service.go:259-260、2334-2369。
- 溯源/dedup（非鉴权，保留）：doccollection/service.go:589 `source_space_item_id=? AND created_by=?`。

## 前端
- web/.../doc-collections/[documentId]/page.tsx:123 `isOwner = doc.created_by === currentUserId`（invariant 下正确）。

## 结论
真实债 = 鉴权不一致（doccollection 查双、doccreation 查单）+ created_by 双重身份，非真双属主。收口为等价重构。
