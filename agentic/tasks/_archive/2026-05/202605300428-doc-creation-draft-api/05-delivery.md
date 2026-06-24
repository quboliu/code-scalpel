# 05 交付总结与闭环

- Task ID: 202605300428-doc-creation-draft-api
- 日期: 2026-05-30
- 任务类型: P 级公共 API 语义调整

## 变更说明

新增 `/doc-creation/drafts` 路径作为 Workbench Doc 草稿主 API，包含列表、创建、读取、更新、版本与建议列表子资源。

保留 `/doc-creation/documents` 兼容别名，绑定到同一组 handler，兼容历史调用。

前端 `api.docCreation` 新增 `drafts` 命名 helper：`listDrafts/createDraft/getDraft/updateDraft/listDraftRevisions/listDraftProposals`，并保留旧 `documents` 系列 helper。

`/workbench/doc` 页面切到 drafts helper，列表读取兼容 `drafts` 优先、`documents` 兜底。

## 验证结果

- 已完成静态改造与本地窄范围类型检查：
  - 后端 `go test` 已通过：`/usr/local/go/bin/go test ./pkg/api/doccreation`
  - 页面新增兼容逻辑不再引发新增的本任务类型问题
- 前端全量类型检查：已通过。
- 新增冒烟脚本：`scripts/doccreation-drafts-smoke.sh`，用于 `POST/GET /doc-creation/drafts` 与 `.../documents` 的接口级回归。
- 独立 `drawv3-smoke` 服务（`deployments/docker-compose.drawv3-smoke.yml`）验证通过：
  - `GET /doc-creation/drafts` => 200
  - `GET /doc-creation/documents` => 200
  - `POST /doc-creation/drafts` => 201
  - `POST /doc-creation/documents` => 201
  - `GET /doc-creation/drafts`（创建后）=> 200

因此本任务已完成语义与代码迁移，HTTP 接口层闭环已实测。

## 闭环结论

核心语义已落地：草稿 API 命名与产品语义对齐，且旧路径兼容。后端与前端类型验收均通过，接口层与 HTTP 接口层闭环已完成，并通过独立 `drawv3-smoke` 运行验证。
