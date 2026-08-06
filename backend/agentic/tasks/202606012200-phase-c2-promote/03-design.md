# 03 方案设计：Phase C2 —— Space 文档「按需提升」为独立 Document

承接 C1（Article/Diagrams 已汇聚 codeset Space 文件，只读）。C2 让用户把一个 codeset Space markdown 文档「提升」成一篇独立 `Document`，从而能走完整的发布到 Market / 绑范式 / fork 流程。

## 语义决策（已定，2026-06-01）
**提升 = 拷贝 + 溯源（与 Fork 同构，不做两套存储实时同步）**：
- 提升一个 owner 自己的 Space markdown 文件 → 在调用者 default collection 建一篇独立 `Document`：`markdown` = 该 Space 文件当前内容，`created_by` = 调用者，`source_space_item_id` = 该 ProjectSpaceItem（溯源），私有（published_revision_id=NULL）。
- codeset 里的 Space 原文件**不变**、**不双向同步**（v1 明确）。这篇独立 Document 从此独立演化，可发布/绑范式/fork。
- 幂等取舍：同一 Space 文件可被重复提升（产生多篇），不去重（与 fork 一致）；UI 可提示「已提升过」但不强阻。

## 数据结构
- `Document` 新增 `SourceSpaceItemID *uuid.UUID gorm:"type:uuid;index"`（可空，溯源指针；不加 FK 约束以免 Space 文件删除连带，纯弱引用）。
- 迁移 `migrate_document_source_space_item.go`：`ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_space_item_id uuid` + index。AutoMigrate 已含 Document，列自动加；迁移保幂等并在 main.go 调用。

## 接口
- `POST /space/my-files/:itemId/promote`（owner-scoped，space 包）：校验该 ProjectSpaceItem 属于调用者（owner_id）且 item_type=file、file_kind=markdown；读其内容（复用 `GetContent`）；调 doccollection 在 caller default collection 建 Document（content+source_space_item_id）；返回新 Document（id 等）。
  - 跨包：space handler 需要 doccollection 的建文档能力 —— 注入 `doccollection.Service` 到 space service，或在 doccollection 暴露 `CreateFromSpaceFile(userID, spaceItemID, title, markdown)`。倾向后者（doccollection 自管 Document 创建 + default collection）。
- 非 markdown / 非 owner / 不存在 → 404/400。

## 前端
- C1 的「来自我的 codeset」markdown 卡片（/doc-collections 文档视图）加 **「提升为文档 (Promote to document)」** 动作 → 调 promote → toast → 跳 `/doc-collections/[newId]`（可编辑/发布）。
- api.ts `space.promoteFile(itemId)`；i18n `assets.promote*`。

## 验证
- 单测：A 提升自己的 Space markdown → 新 Document（owner=A、source_space_item_id 对、私有）；A 提升 B 的 Space 文件 → 404；提升非 markdown → 400。
- 真实端点（隔离栈）：建 Space .md → promote → /documents 出现该文 → 可 publish 到 Market。
- build + test + tsc 全绿。

## 兼容/回滚
- additive（新列 + 新端点 + 前端动作）。回滚去端点/动作；列保留不破坏。P 级（动 schema，但纯加可空列，低风险）。
