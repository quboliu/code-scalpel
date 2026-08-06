# 05-delivery.md — 任务交付总结

task: 202606012200-phase-c2-promote

## 任务目标

实装 Phase C2：Space 文档「按需提升」为独立 Document。
提升语义 = 拷贝 + 溯源，Space 原文件不变，不做双向同步。

## 变更说明

### 后端

| 变更点 | 文件 |
|--------|------|
| `models.Document` 新增 `SourceSpaceItemID *uuid.UUID` 字段（GORM tag + JSON） | `internal/models/document.go` |
| 幂等迁移：`ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_space_item_id uuid` + index | `internal/bootstrap/migrate_document_source_space_item.go`（新建） |
| 在 AutoMigrate 后调用 `bootstrap.MigrateDocumentSourceSpaceItem(db)` | `cmd/server/main.go` |
| `doccollection.Service.CreateFromSpaceFile(userID, spaceItemID, title, markdown)` | `pkg/api/doccollection/service.go` |
| `space.DocCollectionPromoter` 接口（防 import cycle）+ `Service.docPromoter` 字段 + `WithDocPromoter()` | `pkg/api/space/service.go` |
| `Service.PromoteFile(ctx, itemID, callerID)` — owner 校验 + 类型校验 + 委托建 Document | `pkg/api/space/service.go` |
| `POST /space/my-files/:itemId/promote` 路由注册 | `pkg/api/space/handler.go` |
| `PromoteFile` HTTP handler（404/400/201） | `pkg/api/space/handler.go` |
| `PromotedDocumentResponse` + `ToPromotedDocumentResponse()` | `pkg/api/space/dto.go` |
| Router 注入：`spaceService.WithDocPromoter(docCollectionService)` | `pkg/api/router.go` |

### 单测

| 测试 | 文件 |
|------|------|
| `TestPromoteFile_Success`：A 提升自己 markdown → 成功，溯源 ID 对、owner=A、私有 | `pkg/api/space/service_promote_test.go`（新建） |
| `TestPromoteFile_OtherOwner`：A 提升 B 的文件 → ErrItemNotFound | 同上 |
| `TestPromoteFile_NonMarkdown`：A 提升非 markdown → ErrUnsupportedContent | 同上 |
| 修复 `service_test.go` 的 documents DDL（补 source_space_item_id 列） | `pkg/api/doccollection/service_test.go` |

### 前端

| 变更点 | 文件 |
|--------|------|
| `api.space.promoteFile(itemId)` → POST /space/my-files/:itemId/promote | `web/app/src/lib/api.ts` |
| i18n 键：`assets.promote` / `assets.promoteSuccess` / `assets.promoteError`（中英） | `web/app/src/lib/i18n.tsx` |
| `SpaceFilesSection` markdown 卡片加「提升为文档」UploadCloud 图标按钮（hover 显示），点击 → promoteFile → toast + router.push | `web/app/src/app/(dashboard)/doc-collections/page.tsx` |

## 验证结论

- `go build ./...`：通过（0 错误）
- `go test ./pkg/api/space/ ./pkg/api/doccollection/`：全部通过（新增 3 个 promote 单测，历史测试无回归）
- `npx tsc --noEmit`：通过（0 TypeScript 错误）

## 越权防护机制

`PromoteFile` 通过 `WHERE id = ? AND owner_id = ?` 同时过滤 itemID 和 callerID，任何非 owner 的请求都会落入 `ErrItemNotFound`（与「不存在」同一错误码），不泄露他人文件的存在性。

## 未做项（v1 明确排除）

- 双向同步（Space 改动自动更新 Document / 反向）
- 去重检测（同一 SpaceItem 重复 promote 会建多篇 Document）
- Space 原文件删除
