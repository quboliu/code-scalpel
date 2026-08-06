# 05 交付总结

## 文档信息

- Task ID: 202606010353-studio-assets-aggregation
- 需求标题: Studio 跨类型聚合端点 GET /studio/assets
- 日期: 2026-06-01
- 负责人: Codex

## 1. 变更说明

本次新增 authenticated 的 `GET /api/v1/studio/assets` 后端只读聚合端点。端点按当前登录用户聚合本人 DiagramSet 与 Document，返回统一资产列表，支持 `type`、`status`、`q`、`page`、`page_size`。

## 2. 新增/改动文件

- 新增 `pkg/api/studio/dto.go`
- 新增 `pkg/api/studio/service.go`
- 新增 `pkg/api/studio/handler.go`
- 新增 `pkg/api/studio/handler_test.go`
- 修改 `pkg/api/diagramset/service.go`
- 修改 `pkg/api/doccollection/service.go`
- 修改 `pkg/api/router.go`
- 新增任务文档目录 `agentic/tasks/202606010353-studio-assets-aggregation/`

## 3. 聚合与 owner 过滤

- 图侧新增 `diagramset.Service.ListOwnedForStudio`：
  - 条件为 `owner_id = userID`
  - 排除 `source_kind='builtin'`
  - `status` 从 `published_version_no` 是否为 `NULL` 派生
  - 调用既有 `applyPublishedSnapshotsForViewer` 计算 `HasUnpublishedChanges`
- 文侧新增 `doccollection.Service.ListOwnedDocumentsForStudio`：
  - JOIN `document_collections`
  - 条件为 `documents.created_by = userID AND document_collections.owner_id = userID`
  - 排除 `documents.is_archived = true`
  - `status` 从 `published_revision_id` 是否为 `NULL` 派生
  - 调用既有 `applyDocumentPublishState` 计算 `HasUnpublishedChanges`

## 4. 分页合并取舍

Studio service 先分别查询图与文档 owner-scoped 结果，再在内存中跨类型合并，按 `updated_at DESC` 统一排序，最后按 `page/page_size` 截取。代码中已标注这是 MVP 取舍；大数据量下后续可升级为 Studio catalog 读模型。

## 5. 路由注册

- 在 `pkg/api/router.go` 创建 `studioService := studioapi.NewService(diagramSetService, docCollectionService)`。
- 创建 `studioHandler := studioapi.NewHandler(studioService)`。
- 注册 `studioHandler.RegisterRoutes(rg, authMiddleware)`。
- 实际路径为 `GET /api/v1/studio/assets`。

## 6. 验证结果

- `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/studio ./pkg/api/diagramset ./pkg/api/doccollection`: 通过。
- `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go build ./...`: 通过。

## 7. 溢出本片或拿不准处

- 未做前端 Studio 页面。
- 未做 Label。
- 未引入 catalog 读模型；大数据量分页性能是后续优化点。
- 未改 publish/unpublish 与公共库可见性逻辑。
- 未 commit，按用户要求保留工作区改动。

## 8. 闭环结论

本片已闭环：后端聚合端点、owner 隔离、过滤、搜索、分页、路由注册和单测验证均完成。
