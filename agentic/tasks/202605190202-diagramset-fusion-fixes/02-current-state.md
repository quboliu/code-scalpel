# 02 现状盘点 — 7 个 finding 的代码位置与上下文

## 文档信息

- Task ID: 202605190202-diagramset-fusion-fixes
- 日期: 2026-05-19

## 待修代码位置精确指引

### P0-1 builtin 写保护

**`pkg/api/diagramset/service.go:165`** `Update` 方法当前签名：

```go
func (s *Service) Update(id uuid.UUID, req UpdateDiagramSetRequest) (*models.DiagramSet, error) {
    var d models.DiagramSet
    if err := s.db.First(&d, "id = ?", id).Error; err != nil {
        return nil, err
    }
    // 没有 if d.SourceKind == builtin 的 guard
    ...
}
```

**`pkg/api/diagramset/service.go:204`** `Delete` 同理。

**`pkg/api/diagramset/versions_service.go:54`** `CreateVersion` 的注释自己说了：
```go
// parent ownership is NOT enforced here; callers decide whether to allow
// versioning on builtin (typically: forbid, force "复制为我的" first)
```
但实际 handler 没拒绝。

### P0-2 Slug 字段

**`internal/models/diagram_set.go:62`**
```go
Slug string `gorm:"size:255;uniqueIndex:idx_diagram_sets_slug" json:"slug,omitempty"`
```

Go 零值 `""`。PG UNIQUE 容忍多 NULL 但不容忍多 `''`。现在 builtin 143 行能跑通是因为 GORM 把空 string 转 NULL（取决于驱动行为），但这不是显式合同。

### P0-3 CreateVersion 事务体

**`pkg/api/diagramset/versions_service.go:127-134`** 当前事务：

```go
err = s.db.Transaction(func(tx *gorm.DB) error {
    var maxVersionNo int
    if err := tx.Model(&models.DiagramSetVersion{}).
        Where("diagram_set_id = ?", diagramSetID).
        Select("COALESCE(MAX(version_no), 0)").
        Scan(&maxVersionNo).Error; err != nil { return err }
    // ... compute nextVersionNo, switch is_default
    // create version, update parent source + latest_version_no
})
```

事务内**没锁主行**。两个并发 CreateVersion 同时 SELECT MAX → 都拿到相同 maxVersionNo → 一个 Create 因 unique (id, version_no) 失败，另一个成功；但主表 source 被两边的不同 body 顺序覆盖，最终值依赖竞态。

### P1-4 Sunset header

**`pkg/api/middleware/deprecation.go:29`**
```go
c.Writer.Header().Set("Sunset", sunsetDate)
```
`sunsetDate` 入参是 `"2026-06-18"`。RFC 8594 §3 引用 RFC 7231 §7.1.1.1 要求 IMF-fixdate 格式
`Wed, 18 Jun 2026 00:00:00 GMT`。

### P1-5 BindDiagramSet 错误处理

**`pkg/api/workspace/diagram_set_bindings.go:60-63`** 当前：
```go
if err := s.db.Where("diagram_set_id = ? AND is_default = ?", diagramSetID, true).
    First(&defaultVersion).Error; err == nil {
    versionID = &defaultVersion.ID
}
```
所有非 nil err 都被吞。

### P1-6 graph-templates redirect

**`web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx:12`**
```tsx
export default function GraphTemplateDetailRedirect({ params }: { params: { templateId: string } }) {
    redirect(`/diagram-sets/${params.templateId}`)
}
```

直接复用 templateId 段，不查新表是否存在该 id。

### P1-7 backfill

**`internal/bootstrap/ensure_diagram_set_versions.go:60-67`**
```go
if err := db.Create(&v1).Error; err != nil { ... }
if ds.LatestVersionNo < 1 {
    db.Model(&ds).Update("latest_version_no", 1)  // 独立 SQL
}
```

两条独立。

## 现有数据

- diagram_sets: 143 行 builtin (slug 都是 NULL)
- diagram_set_versions: 143 行 v1 (is_default=true)
- diagram_set_extractions: 0
- codeset_diagram_sets: 0
- templates: 0 (旧 templates 体系空)

不改数据。
