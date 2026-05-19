# 04 部署与验证 — 融合 review hotfix

## 文档信息

- Task ID: 202605190202-diagramset-fusion-fixes
- 日期: 2026-05-19

## 部署步骤

```bash
# 编译检查
go build ./...   # ✓ 无错

# 构建镜像
docker compose -f deployments/docker-compose.yml build server frontend
# → Image code-scalpel-server:latest Built
# → Image code-scalpel:latest Built

# 强制重建容器
docker compose up -d --force-recreate server frontend
```

## 7 项 fix 验收

### P0-1 builtin 写保护

```text
PATCH /api/v1/diagrams/<builtin-id>           → 403 + {"error":"builtin diagram is read-only"}
DELETE /api/v1/diagrams/<builtin-id>          → 403
POST   /api/v1/diagrams/<builtin-id>/versions → 403
```

server warn 日志（4 条 — Update 1 × 重复请求 2 次 + Delete 1 + CreateVersion 1）：

```json
{"level":"WARN","msg":"attempted to mutate builtin diagram","op":"update","id":"..."}
{"level":"WARN","msg":"attempted to mutate builtin diagram","op":"delete","id":"..."}
{"level":"WARN","msg":"attempted to mutate builtin diagram","op":"create_version","id":"..."}
```

主表数据未变：`name` 仍是 `空白画布（Draw.io）`，`latest_version_no = 1`。

### P0-2 Slug nullable

不带 slug 连续 POST 两条 user diagram：

```text
POST /api/v1/diagrams { name: "测试-no-slug-1", engine: "mermaid", source: "..." } → 201
POST /api/v1/diagrams { name: "测试-no-slug-2", engine: "mermaid", source: "..." } → 201
```

PG 直查：

```text
 id                                   | name           | slug_is_null
 1ebe4861-448c-43cd-8084-25061f3e4248 | 测试-no-slug-1 | t
 dc829a1c-fbdf-45e2-bfed-4cdb1c493216 | 测试-no-slug-2 | t
```

旧 `string`+UNIQUE 在这场景下会 PG `duplicate key value` 错；改 `*string` 后两条都 NULL，PG UNIQUE 容忍。

### P0-3 CreateVersion 并发保护

user diagram 上 POST 一个版本：

```text
POST /api/v1/diagrams/<user-id>/versions { title: "P0-3 测试", template_body: "..." }
→ 201 { version_no: 1, is_default: true }
```

主表同事务刷新：

```text
 latest_version_no | LEFT(source, 40)
 1                 | graph TD; A-->B; B-->C
```

SELECT FOR UPDATE 已就位（看代码 `clause.Locking{Strength: "UPDATE"}`），单点测试拿不到并发场景，
但语义保证：两个并发 CreateVersion 会被 PG 行锁串行化，不再可能产生 source 覆写竞态。

### P1-4 Sunset HTTP-date 格式

```text
HTTP/1.1 200 OK
Deprecation: true
Link: </diagrams>; rel="successor-version"
Sunset: Thu, 18 Jun 2026 00:00:00 GMT
```

之前是 `Sunset: 2026-06-18`（ISO 8601）。RFC 8594 引 RFC 7231 §7.1.1.1 要求 IMF-fixdate，
现在符合。slog 字段仍走 RFC 3339（`2026-06-18T00:00:00Z`）便于 grep。

### P1-5 BindDiagramSet 错误处理

代码 review 验证：

```go
err := s.db.Where(...).First(&defaultVersion).Error
switch {
case err == nil:                                    versionID = &defaultVersion.ID
case errors.Is(err, gorm.ErrRecordNotFound):        // legal: bind without version
default:                                            return nil, err  // 不再吞错
}
```

未做 fault injection 测试（需要 mock DB 制造非 NotFound 错误），但分支显式区分。

### P1-6 graph-templates/[id] redirect 兜底

```text
SSR GET /graph-templates/abc-test-uuid
→ HTML 含 NEXT_REDIRECT;replace;/diagram-sets?from=legacy&legacy_id=abc-test-uuid;307;
```

`/diagram-sets/page.tsx` 解析 query：`from=legacy` 时显示一行 amber banner，告知用户旧 ID 已失效，
有关闭按钮（点 X 后 `setLegacyDismissed(true)`）。

### P1-7 backfill 事务化

二次启动 server，由于 143 行 v1 已存在，事务跑到 `return nil // already backfilled — no-op` 立即退出，
无副作用、无 warn 日志：

```text
docker logs codescalpel-server | grep -E "Backfilled|backfill"
（无输出 — 全部跳过）
```

代码层：`db.Transaction(func(tx *gorm.DB) error { ... })` 包了 `existing check + Create v1 + Update latest_version_no`，
任何中间步骤报错整体回滚，杜绝半态。

## 回归 — 不破坏原 M1-M6

| 原验收项 | 状态 |
| --- | --- |
| diagram_sets builtin 143 | ✅ |
| diagram_set_versions v1 143 | ✅ |
| `/diagram-sets/[id]` SSR 200 | ✅ |
| `/templates/*` Deprecation header + warn 日志 | ✅（只是 Sunset 改 HTTP-date） |
| 旧 `/graph-templates` redirect | ✅（用 RSC NEXT_REDIRECT） |

测试数据已 SQL 清理（删 2 条 user diagram + 关联 versions/tags），回 143 builtin / 143 v1 初始状态。

## 10 项验收清单结果

| # | 项 | 状态 |
| --- | --- | --- |
| 1 | PATCH builtin 403 | ✅ |
| 2 | DELETE builtin 403 | ✅ |
| 3 | CreateVersion builtin 403 | ✅ |
| 4 | 创建无 slug user diagram 不撞 unique | ✅（2 条都 201） |
| 5 | user diagram 走 createVersion 仍 OK | ✅ |
| 6 | Sunset header RFC 1123 GMT 格式 | ✅ |
| 7 | Bind 时 DB error 上抛 | ⏭️ 代码 review pass，无 fault injection |
| 8 | 旧 URL 跳列表 + query | ✅ |
| 9 | Backfill 单条事务 | ✅（代码层）；二次启动幂等无副作用 |
| 10 | 整体回归无破坏 | ✅ |
