# 03 方案设计

## 候选方案

- **方案①**：给 Document 加独立 owner_id 列，created_by 降级溯源。
  否决：owner_id 必与 collection.owner 同步 = 冗余状态新 bug 源；过度设计（schema+backfill）。
- **方案②a（collection.owner 权威）**：所有鉴权统一到 collection.owner_id；created_by 纯溯源。
  doc-only 查询需 join collections。语义最正（collection=属主容器，未来 collection 转移时
  collection.owner 才是对的，created_by 会 stale）。
- **方案②b（created_by-as-owner）**：把 documents.created_by 当去规范化 doc 属主，单一权威走
  access.CanMutate(actor, &doc.CreatedBy)，doc-only 查询无需 join。efficient，但语义上
  created_by 名不符（叫"创建者"却当属主），且 collection 转移会 stale。

## 倾向：方案②a（collection.owner 权威），待 codex grill 复核

理由：collection 是领域里的属主容器（DocumentCollection 有 owner_id + visibility），
Document 是其内容；"谁拥有 doc" = "谁拥有其 collection"。created_by = 谁写的（溯源）。
未来若支持 collection 所有权转移 / collaborator 创建，②a 仍正确，②b 会错。
代价：部分 doc-only auth 查询从单表 created_by 改为 join collection.owner —— 可接受。

invariant（created_by==collection.owner）恒成立 → ②a 是**等价重构**（`created_by==u AND
owner==u` ≡ `owner==u`）。

## 变更点（方案②a）

鉴权站点统一为 collection.owner_id 权威，created_by 退出鉴权（保留溯源/dedup 用途）：
- doccollection/service.go:321 `created_by=? AND dc.owner_id=?` → `dc.owner_id=?`
- doccollection/service.go:1250/1260 findOwnedDocument（created_by 查 + owner 查）→ owner 权威
- doccollection/service.go:1276 `(created_by=? AND dc.owner_id=?) OR collaborator` → `dc.owner_id=? OR collaborator`
- doccollection/publish_service.go:34/62/81（+90 owner 查）→ owner 权威
- doccreation/paradigm.go:88/360 `d.created_by=? AND c.owner_id=?` → `c.owner_id=?`
- label/service.go:282 `created_by=? AND dc.owner_id=?` → `dc.owner_id=?`
- **保留**（溯源/dedup，非鉴权）：service.go:589 `source_space_item_id=? AND created_by=?`
  （找"我从该 space item 提升的 doc"，是 provenance 查询，不是属主权威判定）。
- doccreation/service.go 已是 collection.owner only → 基本不动（已对齐权威）。

## created_by 去向

保留为溯源字段（谁创建/作者显示 + space-item dedup）；不再参与"能否读/改"判定。
前端 isOwner：当前 `created_by===currentUserId`（invariant 下正确）。收口后宜由 DTO 暴露
明确属主信号（如 collection owner 或 is_owner 布尔）；invariant 恒等下前端暂可不动，
作为收尾项评估。

## 兼容性 / 回滚

纯等价重构，无 schema / 无 backfill。回滚 = git revert。

## 验证

build + 相关包 test；live：owner 读写自有 200 / 非 owner 读他人私有 doc 403 /
（collaborator 表空，构造一个 editor collaborator 验 read+edit 放行、viewer 只读）。
