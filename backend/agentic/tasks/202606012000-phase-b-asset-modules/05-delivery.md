# 05 交付总结 — Market Fork（diagram + document）

**任务**：202606012000-phase-b-asset-modules  
**分支**：`feat/market-fork`  
**commit**：5485e7e

---

## 变更说明

### 后端

| 文件 | 变更内容 |
|------|---------|
| `internal/models/diagram_set.go` | DiagramSet 新增 `ForkedFromDiagramSetID *uuid.UUID`（nullable，有索引） |
| `internal/bootstrap/migrate_diagram_fork.go` | 幂等迁移脚本：`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS forked_from_diagram_set_id uuid` + 索引 |
| `cmd/server/main.go` | AutoMigrate 后调用 `bootstrap.MigrateDiagramFork(db)` |
| `pkg/api/diagramset/service.go` | 新增 `Fork(userID, srcID)` 方法：校验 publicScopeWhere，建副本，返回新行 |
| `pkg/api/diagramset/handler.go` | 注册 `POST /diagrams/:id/fork` 路由，非公开 → 404 |
| `pkg/api/doccollection/service.go` | 新增 `ForkDocument(userID, srcID)` 方法：校验 `published_revision_id IS NOT NULL`，副本存 default collection |
| `pkg/api/doccollection/handler.go` | 注册 `POST /documents/:id/fork` 路由，非公开 → 404 |
| `pkg/api/diagramset/service_test.go` | 新增 3 个 fork 测试（已发布/builtin 成功，私有 → ErrNotFound） |
| `pkg/api/doccollection/service_test.go` | 新增 2 个 fork 测试（已发布成功，私有 → ErrDocumentNotFound） |

### 前端

| 文件 | 变更内容 |
|------|---------|
| `web/app/src/lib/api.ts` | `api.diagramSets.fork(id)` + `api.documents.fork(id)` |
| `web/app/src/lib/i18n.tsx` | `market.fork` / `market.forking` / `market.forkSuccess` / `market.forkError`（中英双语） |
| `web/app/src/app/(dashboard)/market/page.tsx` | 卡片悬浮 Fork 按钮（diagram/doc 才显示），点击 → toast → 跳转资产列表 |

---

## 验证结果

- `go build ./...`：通过（无输出）
- `go test ./pkg/api/diagramset/ ./pkg/api/doccollection/`：全部 PASS（diagramset 16 用例，doccollection 9 用例）
- `npx tsc --noEmit`：通过（无输出）

---

## 安全判定说明

- diagram fork：`publicScopeWhere` 谓词 = `source_kind = 'builtin' OR published_version_no IS NOT NULL`，不命中则 ErrNotFound（既不泄漏存在性，也防止 fork 私有资产）。
- document fork：`published_revision_id IS NOT NULL`，不命中则 ErrDocumentNotFound，同理。
- fork 自己的已发布资产合法（owner 也可 fork）。

---

## 端点示例

```
POST /api/v1/diagrams/<public-diagram-id>/fork
Authorization: Bearer <token>
→ 200 { "id": "<new-id>", "name": "...(fork)", "source_kind": "user", "published_version_no": null, "forked_from_diagram_set_id": "<source-id>", ... }

POST /api/v1/documents/<public-doc-id>/fork
Authorization: Bearer <token>
→ 200 { "id": "<new-id>", "title": "...(fork)", "published_revision_id": null, "forked_from_document_id": "<source-id>", ... }

-- 非公开资产 --
POST /api/v1/diagrams/<private-diagram-id>/fork
→ 404 { "error": "Diagram not found or not public" }
```

---

## TODO（显式遗留）

- `// TODO(market): reference 借用`（指针借用，不复制内容）
- codeset / skill / 范式 fork 留 TODO，当前仅 diagram + document 实装
