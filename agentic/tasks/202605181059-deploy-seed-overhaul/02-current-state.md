# 02 现状分析 — drawv3-smoke seed overhaul

## 文档信息

- Task ID: `202605181059-deploy-seed-overhaul`
- 日期: 2026-05-18

## 一、`internal/bootstrap/templates/` 实地清单

| 子目录 | 文件数 | 文件后缀 | 是否被代码引用 |
| --- | --- | --- | --- |
| `mermaid/` | 20 | `.mmd` | `//go:embed templates/mermaid/*.mmd` (seed_templates.go:17)，但 `EnsureSystemTemplates` 实际是 no-op |
| `graphviz/` | 38 | `.dot` | `//go:embed templates/graphviz/*.dot` (行 20)，同上 |
| `d2/` | 77 | `.d2` | `//go:embed templates/d2/*.d2` (行 23)，同上 |
| `plantuml/` | 2 | `.puml` | `//go:embed templates/plantuml/*.puml` (行 26)，同上 |
| `markdown/` | 10 | `.md` | `//go:embed templates/markdown/*.md` (行 29)，被 `seedDocTemplates` 引用但**未被调用** |
| `markdown_examples/` | 10 | `.md` | `//go:embed templates/markdown_examples/*.md` (行 32)，同上 |

总样例 = **157 个文件**，DB 入库 = **0**。

## 二、bootstrap 链路代码现状

### cmd/server/main.go 启动调用

```go
// 行 123-154
EnsureDemoUser(db, cfg.DemoUser)                          // ✅ 跑了 — demo admin 建立
EnsureSystemTemplates(db)                                  // ⚠ 跑了但 no-op
MigrateDocTemplatesToCollections(db, demoUser.ID)         // ⚠ 跑了但 query 空表 → 空跑
BackfillDocumentFrameworks(db)                             // 跑了但 documents 空
EnsureSystemCardDecks(db)                                  // 跑了（card_decks 表，本任务不动）
EnsureSystemDiagrams(db)                                   // ✅ 跑了 — 6 个 builtin
```

### seed_templates.go 实际

```go
func EnsureSystemTemplates(db *gorm.DB) error {
    // 行 106-117 注释：
    // Diagram templates (kind='diagram') are no longer seeded; they have been
    // migrated to the per-user default document collection as fenced markdown
    // code blocks. See bootstrap.MigrateDiagramTemplatesToCollections.
    _ = mermaidFS     // 故意压制 unused warning
    _ = graphvizFS
    _ = d2FS
    _ = plantumlFS
    if created > 0 { ... }
    return nil
}

// seedDocTemplates 函数定义了但 EnsureSystemTemplates 不调用！
// 即使调用了也会跑空（DocTemplateRegistry 有 10 个 key，对应 markdown/*.md）
```

### migrate_doc_templates.go 实际

```go
func MigrateDocTemplatesToCollections(db, adminID) error {
    collection = ensureDefaultCollectionForMigration(db, adminID)
    db.Where("kind = ?", "document").Find(&templates)
    if len(templates) == 0 { return nil }   // ← 当前在这里 return
    // ... 后续 migrate 逻辑（如果有 templates 的话）正确
}
```

### `MigrateDiagramTemplatesToCollections`

**全仓 grep 找不到定义** — 只在 seed_templates.go:108 的注释里被「See」引用。**占位 TODO，从未实装**。

## 三、Codesets / Upload / MinIO 现状

### compose 缺 minio 服务

`deployments/docker-compose.drawv3-smoke.yml` 共 4 个服务：

```yaml
services:
  plantuml:
  postgres:
  server:
  frontend:
```

server 服务的 env 包含（行 75-79）：

```yaml
- MINIO_ENDPOINT=
- MINIO_ACCESS_KEY=
- MINIO_SECRET_KEY=
- MINIO_BUCKET=
- MINIO_USE_SSL=false
```

**4 个空值覆盖了 `internal/config/config.go:212-223` 中的 default**（默认本应是 `localhost:9000 / admin / Admin123456! / codescalpel`）。

### server 启动逻辑

`cmd/server/main.go:177-185`：

```go
s3Client, err := s3.NewClient(cfg.MinIO)
if err != nil {
    slog.Error("Failed to create S3 client", "error", err)
    s3Client = nil     // 优雅降级
}
if s3Client != nil {
    s3Client.EnsureBucket(ctx)   // 自动创建 bucket
}
router := api.NewRouter(db, cfg, neo4jClient, s3Client)  // 即使 nil 也注入
```

→ server 自身能启动，但所有走 s3Client 的请求会 nil panic 或 500。upload 路径就是这一支。

### Upload API 链路

| 步骤 | 端点 | Handler |
| --- | --- | --- |
| 1 | POST /api/v1/projects | project/handler.go:36 — 创建 Project 行 |
| 2 | POST /api/v1/projects/:id/upload-url | upload/handler.go:36 — 拿 presigned PUT URL |
| 3 | PUT \<presigned-url\> | （直接打 MinIO）— 上传 zip |
| 4 | POST /api/v1/projects/:id/upload-complete | upload/handler.go:82 — 确认 + 触发后处理 |
| 5 | POST /api/v1/projects/:id/analyze | （需查 router 具体路径）— 创建 code_analysis job |

`git_url` 模式：service.go:65-67 直接返回 `ErrUnsupportedSource`，本任务**不补**。

## 四、`/documents` 前端路由（确认入库后用户可见）

| 文件 | 用途 |
| --- | --- |
| `web/app/src/app/(dashboard)/documents/page.tsx` | 列表 |
| `web/app/src/app/(dashboard)/documents/[id]/page.tsx` | 详情 |

DB 表 `documents` 字段（来自 migrate_doc_templates.go:66-75）：

| 字段 | 内容 |
| --- | --- |
| `collection_id` | 默认 collection UUID |
| `title` | 文档标题 |
| `icon` | "📄" |
| `tags` | JSON array |
| `content` | plate.js JSON (rich text) |
| `markdown` | 原始 markdown 字符串（**新 seed 的 fenced 内容存这里**）|
| `word_count` | len(strings.Fields(markdown)) |
| `created_by` | demo admin uuid |

## 五、可复用助手函数清单

| 函数 | 位置 | 作用 |
| --- | --- | --- |
| `ensureDefaultCollectionForMigration` | migrate_doc_templates.go | 拿/建 demo admin 默认 collection |
| `buildMinimalPlateContent` | migrate_doc_templates.go | markdown → plate.js content JSON（最小化版）|
| `slugify` | seed_templates.go:287 | 文件名 → slug |
| `seedFromFS` | seed_templates.go:221 | 通用「读 embed FS + 写 Template + 写 TemplateVersion」—— 本任务可借鉴改写为「写 Document」|
| `DocTemplateRegistry` | seed_templates.go:43-94 | markdown 文件 → 显示名+摘要+tags |

## 六、demo admin user

```
id    : 20ede96b-3d06-42ce-ba17-b252d2681167
email : admin@codescalpel.local
password: Admin123456!
```

bootstrap 的 seed 都归到这个 user 名下。

## 七、当前 DB 实测计数（基线，本任务执行前）

```
diagram_sets:
  d2/builtin     1   drawio/builtin   1
  excalidraw/b   1   graphviz/b       1
  mermaid/builtin 1  mermaid/user     3
  plantuml/builtin 1

documents     : 0
templates     : 0
projects      : 0
diagram_index_jobs: ? (未查)
users         : 1 (demo admin)
```
