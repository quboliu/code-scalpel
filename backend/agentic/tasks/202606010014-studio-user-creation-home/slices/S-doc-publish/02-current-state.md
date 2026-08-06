# 02 现状分析

## 文档信息

- Task ID: 202606010306-document-publish-closure
- 需求标题: Document 发布闭环：published 指针、公共读快照、publish/unpublish 与公共列表
- 日期: 2026-06-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/doccollection/handler.go`
- 关键服务: `pkg/api/doccollection/service.go`
- 数据模型: `internal/models/document.go`、`internal/models/doc_creation.go`
- 启动迁移: `cmd/server/main.go`、`internal/bootstrap/*`
- 参考实现: `pkg/api/diagramset/publish_service.go`、`pkg/api/diagramset/service.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `internal/models/document.go` | Document 主表模型 | 是，增加发布指针与 DTO 辅助状态 |
| `internal/models/doc_creation.go` | DocumentRevision 与 collaborator 模型 | 否，复用 |
| `internal/bootstrap/migrate_diagram_set_published_version.go` | Diagram 幂等迁移参考 | 否 |
| `cmd/server/main.go` | AutoMigrate 与启动期迁移挂载 | 是 |
| `pkg/api/doccollection/service.go` | Document collection 业务逻辑 | 是 |
| `pkg/api/doccollection/handler.go` | HTTP 路由与错误映射 | 是 |
| `pkg/api/doccollection/dto.go` | Document DTO | 是 |
| `pkg/api/doccollection/service_test.go` | 现有 doccollection 单测 | 是，新增发布闭环测试 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
GET /documents/:id
  -> auth middleware 取 userID
  -> doccollection.Handler.GetDocument
  -> doccollection.Service.GetDocument
  -> findOwnedDocument
  -> ToDocumentResponse
```

```text
POST /documents/:id/publish
  -> 当前无路由
```

```text
GET /public/documents
  -> 当前无路由
```

### 2.2 关键调用说明

- `findOwnedDocument` 先按 `documents.id + documents.created_by` 取文档，再确认 `document_collections.owner_id`，属于双重归属校验。
- `doccreation.Service` 已有 `findReadableDocument`，通过 `document_collaborators` 支持 owner/collaborator 读。
- `DocumentRevision` 有 `MarkdownSnapshot`、`ContentSnapshot`、`ChangeKind` 等字段，可承载不可变发布快照。

## 3. 当前实现机制

### 3.1 功能行为

- `GET /documents/:id` 目前只返回 owner 可见文档。
- `PATCH /documents/:id` 只更新主表 live markdown/content，不创建 `DocumentRevision`。
- `Document.CurrentRevisionID` 指向最新 revision，但 live markdown 可以领先于该 revision。
- `POST /doc-creation/drafts/:id/publish` 是 Export to Space，不是可见性 publish。

### 3.2 关键逻辑

- `CreateDocument` 写 `documents.markdown` 与 `documents.content`。
- `UpdateDocument` 对 markdown 仅更新主表，并更新 `word_count`。
- `ToDocumentResponse` 直接输出主表 `Markdown` 与 `Content`。
- Diagram 发布闭环通过 published 指针 + public scope + snapshot 覆盖实现公共读隔离。

### 3.3 已有保护/约束

- Document owner 归属不靠单列 owner，而是 `created_by` + collection owner 双重校验。
- owner 不符目前映射成 404，符合不泄漏存在性的要求。
- Collaborator 模型存在，但 doccollection 单篇读尚未接入。

## 4. 已知问题

- `documents` 缺少 `published_revision_id`。
- 没有 `/documents/:id/publish` / `/documents/:id/unpublish`。
- 非 owner 没有公共读已发布快照的路径。
- 没有 `/public/documents` 公共列表。
- DTO 没有 `published_revision_id` 与 `has_unpublished_changes`。
- 由于 live markdown 可能不 bump revision，不能照搬 Diagram 的版本号比较方式。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Document collection API。
- Document revision 快照表。
- 启动期迁移。

### 5.2 相关接口

- 既有 `GET /documents/:id` 需要增加 owner/collaborator 与 public 分流。
- 新增 `POST /documents/:id/publish`。
- 新增 `POST /documents/:id/unpublish`。
- 新增 `GET /public/documents`。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `documents` 当前有 `current_revision_id`，无 `published_revision_id`。
- `document_revisions` 当前可保存 markdown/content 快照。
- `document_collaborators` 可表达可读协作者。

## 6. 上下游影响

### 6.1 上游依赖

- Auth middleware 提供 userID。
- GORM AutoMigrate 负责基础列同步，启动期 raw SQL 负责 FK/index 幂等保障。

### 6.2 下游影响

- 前端后续可用 `published_revision_id` 和 `has_unpublished_changes` 展示发布状态。
- 公共 Articles 库后续可直接接 `/public/documents`。
- 旧 Export to Space 不受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 发布指针、发布/下架接口、公共读快照、公共列表、内容级未发布状态。
- 后续设计重点: 单篇读必须先判断 owner/collaborator live 可见性，再 fallback 到 published snapshot；列表必须批量加载 published revision，避免 N+1。
