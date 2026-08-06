# 02 现状分析

## 后端

- `pkg/api/doccollection/service.go:CreateFromSpaceFile`（~570）：无条件 `s.db.Create(&doc)`，每次 promote 建新副本（非幂等）。doc 带 `SourceSpaceItemID=&spaceItemID`。
- `pkg/api/space/service.go:PromoteFile`：取 SpaceItem 当前 revision markdown → 委托 `docPromoter.CreateFromSpaceFile`。
- `internal/models/document.go`：`SourceSpaceItemID *uuid.UUID`（已有列 + migration `migrate_document_source_space_item.go`）。
- `pkg/api/doccollection/dto.go:DocumentResponse / ToDocumentResponse`：**未暴露** source_space_item_id。

## 前端

- `web/app/src/lib/api.ts:DocumentItem`：无 source_space_item_id 字段。
- `doc-collections/page.tsx`：
  - codeset 卡 `onOpen={() => router.push('/codesets/{project_id}/space')}`（跳 space，非文档详情）。
  - `promoteMutation`：成功后跳 `/doc-collections/{doc.id}` + toast「已提升」。卡上有独立「提升」按钮（UploadCloud）。
  - feed 合并 built-in doc + codeset 文件，无去重（提升后会重复出现）。
- `doc-collections/[documentId]/page.tsx`：加载 `api.documents.get(id)` → MarkdownView 预览 + 编辑 + 标签 + 范式 + DocSideModules（owner 全功能）。

## 关键

- 接入 = 把 codeset 文件复制成 Document 即可享受全部文档功能（详情页已就绪）。
- 缺：promote 幂等去重 + source 字段暴露 + 卡片点开走这个流程 + feed 去重。
