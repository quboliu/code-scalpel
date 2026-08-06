# 02 现状分析

## 文档信息

- Task ID: 202606010353-studio-assets-aggregation
- 需求标题: Studio 跨类型聚合端点 GET /studio/assets
- 日期: 2026-06-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 DiagramSet

- 模型在 `internal/models/diagram_set.go`。
- API service/handler/dto 在 `pkg/api/diagramset/`。
- owner 字段为 `OwnerID *uuid.UUID`；builtin 用 `source_kind='builtin'` 表示系统模板。
- 发布指针为 `PublishedVersionNo *int`；`nil` 表示未发布。
- `HasUnpublishedChanges` 是非持久化字段，由 service 的 `applyPublishedSnapshotsForViewer` 按已发布版本内容与当前 `Source` 比对后填充。

### 1.2 Document

- 模型在 `internal/models/document.go` 与 `internal/models/document_collection.go`。
- API service/handler/dto 在 `pkg/api/doccollection/`。
- owner 语义为 `documents.created_by = userID` 且父 `document_collections.owner_id = userID`。
- 归档字段为 `documents.is_archived`。
- 发布指针为 `PublishedRevisionID *uuid.UUID`；`nil` 表示未发布。
- `HasUnpublishedChanges` 是非持久化字段，由 `applyDocumentPublishState` 按已发布 revision 快照与当前 markdown 比对后填充。

### 1.3 路由

- v1 路由集中在 `pkg/api/router.go` 的 `registerV1Routes`。
- 各 API 模块使用 `NewService`、`NewHandler`、`RegisterRoutes(rg, authMiddleware)` 模式注册。
- 用户身份由 `pkg/api/middleware.Auth` 注入，handler 通过 `middleware.GetUserID` 获取。

## 2. 关键路径

1. 请求进入 `/api/v1`。
2. Studio handler 走 auth middleware。
3. handler 解析 query 并获取 `userID`。
4. Studio service 调用图、文两侧 owner-scoped 列表方法。
5. Studio service 将两类模型映射为统一资产项，按 `updated_at DESC` 排序并分页。
6. handler 返回统一 JSON。

## 3. 已知问题与差距

- 当前无 `pkg/api/studio` 包。
- DiagramSet 现有 `List` 是 visible scope：包含 builtin 和他人已发布内容，不适合作为 Studio「我的」列表。
- Document 现有 collection 内列表必须先指定 collection，不提供跨 collection owner 文档列表。
- Studio 需要跨类型统一分页；当前没有 catalog 读模型，只能在本片采用内存合并。

## 4. 上下游影响

- 上游: 依赖 auth middleware 的 `userID`。
- 下游: 只读 diagram/document 表与发布快照表。
- 前端: 后续可直接消费新端点；本片不改前端。
- 公共库: 不变。

## 5. 现状结论

- 两侧已有严格 owner 判断和内容比对逻辑，可复用。
- 需要补两个 owner-scoped 列表方法，避免 Studio 直接复刻两套 access policy。
- 可在不改 schema 的情况下完成本片。
