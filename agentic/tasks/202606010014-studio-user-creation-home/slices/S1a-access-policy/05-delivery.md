# 05 交付总结

## 文档信息

- Task ID: 202606010203-diagramset-access-policy
- 需求标题: DiagramSet 统一访问控制与跨用户 IDOR 修复（S1a）
- 日期: 2026-06-01
- 负责人: Codex

## 1. 任务目标

修复 DiagramSet 跨用户 IDOR，建立 S1a 临时 public/owner/visible 访问控制地基。

## 2. 交付内容

- 在 `pkg/api/diagramset/service.go` 集中新增 `publicScopeWhere`、`visibleScopeWhere`、`applyVisibleScope`、`getMutableDiagramSet`：
  - S1a public = `source_kind = 'builtin'`。
  - 注释明确 S1b 扩展点：`builtin OR published_version_no IS NOT NULL`。
  - visible = public OR `owner_id = userID`。
  - 写路径非 builtin 必须 owner；跨用户统一 `ErrNotFound`。
- service 签名增加 `userID uuid.UUID`：
  - `List`、`Get`、`ThumbnailRef`、`Update`、`Delete`、`EnqueueReindex`、`Search`。
  - versions service 的 `ListVersions`、`GetVersion`、`CreateVersion`。
- handler 透传当前用户：
  - `/diagrams` list/get/update/delete/search/reindex。
  - `/diagrams/:id/versions*`。
  - unauth thumbnail 代理传 `uuid.Nil`，S1a 下只允许 public builtin 缩略图，避免私有缩略图泄漏。
- 必要 Go 调用点适配：
  - `pkg/api/doccreation` 创建 AI diagram version 时传创建者 `userID`。
  - `pkg/api/drawchat` 从 handler 取 `userID`，用于 `@diagram` 解析。
  - generic drawtools 没有 per-user context，保守传 `uuid.Nil`，只查 public builtin。
- 新增 `pkg/api/diagramset/service_test.go` 回归测试：
  - 用户 B `Get` / `Update` / `Delete` 用户 A 私有图返回 `ErrNotFound`。
  - 任意用户可 `Get` builtin。
  - owner 可 `Get` / `Update` / `Delete` 自己的图。
  - builtin 对 `Update` / `Delete` / `EnqueueReindex` / `CreateVersion` 仍返回 `ErrBuiltinReadOnly`。

## 3. 验证结果

- `GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go test ./pkg/api/diagramset/...` 通过。
- `GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go build ./...` 通过。
- `git diff --check` 通过。

## 4. 闭环结论

S1a 已闭环：DiagramSet 核心读路径统一按 visible scope 收口，写路径统一按 owner scope 收口，已核实的跨用户 Get/Update/Delete IDOR 被回归测试锁住。未做 S1b 的 published 指针、公共快照 JOIN、schema/migration、Document/doccollection、前端或 Docker。

需 primary agent 决策的后续点：私有 diagram thumbnail 因当前 auth 是 Bearer-only，`<img>` 无法带 token；本片为防泄漏先让 unauth thumbnail 代理 public-only。若 Studio 需要展示私有缩略图，需要 S1b/S 后续设计签名 URL、cookie auth 或鉴权代理方案。
