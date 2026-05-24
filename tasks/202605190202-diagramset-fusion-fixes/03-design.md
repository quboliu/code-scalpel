# 03 方案设计 — 融合 review hotfix

## 文档信息

- Task ID: 202605190202-diagramset-fusion-fixes
- 日期: 2026-05-19

## 每项 fix 的具体改动

### P0-1 builtin 写保护

新增导出 sentinel：

```go
// pkg/api/diagramset/service.go
var ErrBuiltinReadOnly = errors.New("builtin diagram is read-only")
```

在 `Update / Delete / CreateVersion`（三个 service 方法）入口先查主行，若 `SourceKind == builtin` 直接返回 `ErrBuiltinReadOnly`。

handler 层捕获该错误 → HTTP 403 + `{"error": "builtin is read-only"}`。

### P0-2 Slug nullable

`Slug string` → `Slug *string`。GORM tag 加 `default:NULL`：

```go
Slug *string `gorm:"size:255;uniqueIndex:idx_diagram_sets_slug;default:NULL" json:"slug,omitempty"`
```

字段所有写入路径（Create/Update/seed/backfill）若用户传 `""` 显式置 nil。
JSON 输出走 `omitempty`，已有前端代码兼容（前端 `slug?: string`）。

### P0-3 CreateVersion 并发保护

事务首段加 SELECT FOR UPDATE 锁主行（PG 支持）：

```go
err = s.db.Transaction(func(tx *gorm.DB) error {
    var parent models.DiagramSet
    if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
        First(&parent, "id = ?", diagramSetID).Error; err != nil {
        return err
    }
    // 后续逻辑保持原状
})
```

行锁持续整个事务，杜绝并发 SELECT MAX 冲突 + 主表 source 竞态。

### P1-4 Sunset HTTP-date 格式

参数语义改为 `time.Time`：

```go
func Deprecation(sunset time.Time, successorPath, reason string) gin.HandlerFunc {
    sunsetStr := sunset.UTC().Format(http.TimeFormat)  // "Wed, 18 Jun 2026 00:00:00 GMT"
    ...
}
```

调用方传 `time.Date(2026, 6, 18, 0, 0, 0, 0, time.UTC)`。

### P1-5 BindDiagramSet 错误处理

```go
err := s.db.Where(...).First(&defaultVersion).Error
if err == nil {
    versionID = &defaultVersion.ID
} else if !errors.Is(err, gorm.ErrRecordNotFound) {
    return nil, err
}
// fallthrough: NotFound 时 versionID 保持 nil
```

### P1-6 redirect fallback

把 `/graph-templates/[templateId]` 改为：
- 先用 server fetch 查 `GET /diagrams/:id`（带 server-side service-account token 或路径 200/404 判定）
- 命中 → `redirect(/diagram-sets/:id)`
- 不命中 → `redirect('/diagram-sets?from=legacy&missing=' + templateId)`

为了避免引入新依赖（server component 里调内部 API 要带 cookie / token），更简单方案：

直接 `redirect('/diagram-sets?from=legacy&legacy_id=' + templateId)`，让列表页解析 query 显示提示
"从旧地址跳转过来，原模板 ID 未在新系统里找到对应"。

**采用后者**（不引入新调用、UX 一致）。

列表页（`/diagram-sets/page.tsx`）解析 `useSearchParams`，若有 `from=legacy` 显示一行 banner，用户点关闭消失。

### P1-7 backfill 事务化

单 diagram 改为 `db.Transaction(func(tx *gorm.DB) error { create + update })`：

```go
for _, id := range ids {
    err := db.Transaction(func(tx *gorm.DB) error {
        // skip if v1 exists
        // load ds
        // create v1
        // update latest_version_no if < 1
    })
    if err != nil { slog.Warn(...) }
}
```

半态消失：一个 diagram 的两步要么都生效要么都回滚，下次启动可继续 backfill。

## 实施顺序

1. 写 model 改动（Slug） + 先 build 看 GORM 接收
2. 写 service guard + sentinel error
3. 写 versions_service 加锁 + parent 加载方式调整
4. 写 workspace bindings 错误处理
5. 写 middleware/deprecation 改签名 + 调用方四处更新
6. 写 bootstrap backfill 事务
7. 写前端 redirect + 列表 banner
8. build server / frontend
9. 验证 7 项 + 回归 M1-M6
10. commit + push

## 风险与回滚

- 单 commit 落地，`git revert` 一次回退所有 fix
- 不动 schema，DB 层面无回滚动作
- 每项 fix 都有对应的"原行为"，验证过的 curl 走原路径仍能跑（user diagram CRUD 不变）

## 监控

- M6 已有的 `slog.Warn("deprecated endpoint called")` 行不变
- 新增（可选）`slog.Warn("attempted to mutate builtin diagram")` 当 guard 触发时打一行，监控有没有用户/代码意外地试图改 builtin

## 灰度

跟前置 M1-M6 一样：dev → staging → prod 顺序部署。本任务**不需要新一轮灰度**，因为它是 hotfix，且**所有改动都是收紧约束**（builtin guard、并发锁、错误上抛、redirect 兜底），不放宽任何已有路径。
