# 02 现状分析（Explore 实测）

## Document 编辑/保存链路

- 前端：`api.documents.update(id, {markdown, content, title, tags, ...})` → `PATCH /documents/:id`（显式保存，无 autosave）。
- 后端：`doccollection/handler.go:UpdateDocument`（owner-only `created_by==userID`）→ `service.go:UpdateDocument(~1131)`：**直接 UPDATE `documents` 行**（markdown/content/word_count/...），**不建 DocumentRevision**（revision 仅 doc-creation/agent 流程建）。无 version/etag 乐观锁；GORM 自动 bump updated_at。
- 模型 `DocumentRevision`（doc_creation.go）：MarkdownSnapshot/ContentSnapshot/ParentRevisionID/ChangeKind… `documents.current_revision_id`/`published_revision_id` 指向，但普通编辑不写。

## Space 文件编辑/保存链路

- 前端：`api.space.updateContent(projectId, path, {content, base_revision_id?, change_summary?})` → `PUT /projects/:id/space/content?path=`（支持乐观锁）。
- 后端：`space/handler.go:UpdateContent`（owner + authorizeProject write）→ `service.go:UpdateContent(~671)`：事务内校验 owner + `base_revision_id==current_revision_id`（乐观锁）→ `createRevision(~1160)`：sha256 + CAS（≤16KB inline `content_text` / >16KB blob）+ `version_no=max+1` + `parent_revision_id=旧current` + change_summary → 更新 `ProjectSpaceItem.current_revision_id / storage_backend / subtree_version / updated_at` → 失效 tree 缓存。
- 模型 `ProjectSpaceItem` / `ProjectSpaceRevision`（project_space.go）：内容 CAS 双写、Git 式 parent 链、软删。

## 链接现状

- 单向 `Document.SourceSpaceItemID(*uuid) → project_space_items.id`（promote 时写，幂等 get-or-create）。
- **无反向指针**（item 上无 document 列）、**无 binding 表**、**无 last-synced 跟踪**、**无任何双向同步设施**。Phase C2 TODO 提到「codeset↔Document 绑定」但未实装。

## 关键约束 / 风险点

- 回写要走 space `createRevision`，需把 space service 注入 doccollection service（DI 改动）。
- 并发：space 有乐观锁、Document 无 → 双向时冲突策略需明确（后写覆盖 / base_revision 检查 / 提示）。
- Document 的 publish/fork 依赖 `documents.markdown` 快照；若改活绑定（内容外置）会牵动这些路径。
- promote 已幂等；接入的 Document 编辑权 owner==created_by，space 编辑权 owner==space owner（同一用户场景下一致）。

## 可选架构（详见 03）

- A 回写-on-save（+ 打开刷新）：最小、复用 revision 链、最终一致。
- B 活绑定（Document 内容即 space 内容）：单一真相源、永不分叉，但重写 Document 读取/保存/发布/fork。
- C 同步 job + 冲突表：最重、过度。
