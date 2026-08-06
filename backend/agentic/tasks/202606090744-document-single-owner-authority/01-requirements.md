# 01 需求分析 — Document 单一属主权威收口

任务 ID：202606090744-document-single-owner-authority
级别：P（鉴权）

## 背景

B 大块（ADR 0013）Slice 3。Document 的鉴权当前用"两级"：documents.created_by + 其
collection 的 document_collections.owner_id。复核（live DB）确认：47 个 document 中
created_by ≠ collection.owner_id 的有 **0 个**（恒等，因当前只有 collection owner 能建 doc），
collaborator 表为空。

真实债不是"双属主"，而是：
1. **鉴权不一致**：doccollection 服务查 `created_by AND collection.owner`（两级都查），
   doccreation 服务只查 `collection.owner`，publish_service 防守深度查两个。三处对"owner"
   定义不一致（恒等时无害，invariant 破时会产生分歧）。
2. **created_by 双重身份**：既当鉴权属主又当溯源元数据，语义含混。前端用
   `created_by===currentUserId` 判 isOwner，后端却查 collection.owner。

## 目标

把 Document 鉴权收口到**单一属主权威**，消除 doccollection/doccreation 不一致，
明确 created_by 的角色，对齐北极星单一 owner 模型。

## 非目标

- 不引入新的协作能力（DocumentCollaborator ACL 维持现状：viewer/commenter/editor/owner，
  editor+ 可编辑、owner 管协作）。
- 不碰 publish 指针（Slice 4）、fork/reference 对称（Slice 5）。
- 不做大数据迁移（invariant 恒等 → 收口是等价重构）。

## 用户故事

- 作为维护者，"谁拥有这个 document"只有一个权威判据，doccollection 与 doccreation 一致。
- 作为安全负责人，鉴权不依赖恒等巧合，invariant 万一破裂也不会两服务给出相反答案。

## 影响范围

pkg/api/doccollection、pkg/api/doccreation、pkg/api/label；可能前端 isOwner 判定 + DTO。

## 约束 / 风险

- 等价优先：invariant（created_by==collection.owner）恒成立 → 收口须等价，不改放行集合。
- 安全敏感：错则越权或误拒。须 live 三态 + collaborator 路径验证。

## 验收

- 单一权威：所有 document 读/写鉴权走同一属主定义。
- build/test/live 三态（owner 读写自有 / 非 owner 被拒 / collaborator 按 role 读或编辑）通过。
