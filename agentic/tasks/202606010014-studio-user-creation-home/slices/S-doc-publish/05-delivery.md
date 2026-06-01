# 05 交付总结与闭环

## 文档信息

- Task ID: 202606010306-document-publish-closure
- 需求标题: Document 发布闭环：published 指针、公共读快照、publish/unpublish 与公共列表
- 日期: 2026-06-01
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 为 Document 增加 `published_revision_id` 发布指针、幂等迁移和 server 启动挂载。
- 新增 `POST /documents/:id/publish` 与 `POST /documents/:id/unpublish`，仅 owner 可操作。
- 扩展 `GET /documents/:id`：owner/collaborator 返回 live 文档；其他用户仅在已发布时返回 published revision 快照。
- 新增 `GET /public/documents`，跨用户列出已发布文档，支持分页与 title 搜索。
- DTO 增加 `published_revision_id` 与 `has_unpublished_changes`。
- 增加 Document 发布闭环单测，并补齐 doccreation sqlite 测试 schema。

### 2. 为什么这么改

- ADR 要求 Studio 创作资产默认私有、显式 Publish 后公共可见，且公共读必须冻结在最后一次发布快照。
- Document 侧 live `documents.markdown` 可能领先于 `current_revision_id`，所以未发布状态必须按内容比较，而不是只看 revision 指针是否相等。
- Document 归属仍采用 `created_by` + `document_collections.owner_id` 双重校验，不新增 `documents.owner_id`，避免双真源。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `internal/models/document.go` | 数据模型 | 新增 `PublishedRevisionID` 与非持久化 `HasUnpublishedChanges` |
| `internal/bootstrap/migrate_document_published_revision.go` | 迁移 | 新增 `documents.published_revision_id` 幂等迁移、索引、FK |
| `cmd/server/main.go` | 启动流程 | AutoMigrate 后挂载 `MigrateDocumentPublishedRevision` |
| `pkg/api/doccollection/publish_service.go` | 业务逻辑 | 新增 publish/unpublish、事务锁、owner-only、snapshot 复用/创建 |
| `pkg/api/doccollection/service.go` | 业务逻辑 | 新增公共读快照分流、公共列表、批量发布状态计算、collaborator live 读 |
| `pkg/api/doccollection/handler.go` | HTTP | 新增 publish/unpublish 路由和 `/public/documents` |
| `pkg/api/doccollection/dto.go` | DTO | 新增 publish request、public list response、发布状态字段 |
| `pkg/api/doccollection/service_test.go` | 测试 | 新增发布快照、下架、并发冲突、owner-only 单测 |
| `pkg/api/doccreation/service_test.go` | 测试 | 补测试 schema，适配新增 Document 列与当前 Diagram 列 |
| `agentic/tasks/202606010306-document-publish-closure/*` | 文档 | 任务分析、设计、验证、交付、命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 不新增配置项。

#### 4.2 接口变更

- 是否有: 有。
- 详情:
  - `POST /documents/:id/publish`，body 可选 `{ "expected_revision_id": "uuid" }`，owner-only；冲突映射 409。
  - `POST /documents/:id/unpublish`，owner-only。
  - `GET /public/documents?page=&page_size=&q=`，公开列出已发布文档。
  - `GET /documents/:id` 新增非 owner published snapshot fallback。

#### 4.3 数据变更

- 是否有: 有。
- 详情:
  - `ALTER TABLE documents ADD COLUMN IF NOT EXISTS published_revision_id uuid`
  - `CREATE INDEX IF NOT EXISTS idx_documents_published_revision ON documents (published_revision_id)`
  - `fk_documents_published_revision` 指向 `document_revisions(id) ON DELETE SET NULL`

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要。涉及 DB schema、公共接口与可见性。

#### 5.2 回滚方式

- 代码回滚即可停用新接口与新分流。
- 若需要立即下架所有公共文档，可执行 `UPDATE documents SET published_revision_id = NULL`。
- nullable 列和 revision 快照可保留，不影响私有编辑。

### 6. 已知限制

- 未新增前端入口。
- 未启动服务做真实 HTTP 冒烟，按任务约束只做 Go build 与包级单测。
- `/public/documents` 按公共库语义未挂 auth。若 primary 希望公共库也要求登录，可后续调整路由。
- 当前 DTO 对公共读者也会返回 `has_unpublished_changes`，这符合本片“按内容算对”的要求，但会让公共读者知道作者有未发布草稿；如产品判定该状态 owner-only，可后续按 viewer 分流隐藏。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 增加发布指针与迁移 | 完成 | model + raw migration + server 挂载 |
| publish 端点 | 完成 | owner-only、可选 expected revision、事务锁、快照创建/复用 |
| unpublish 端点 | 完成 | owner-only，清空发布指针 |
| 公共读快照 | 完成 | owner/collaborator live；其他用户 published snapshot fallback |
| 公共列表 | 完成 | `/public/documents`，分页 + title 搜索 + published snapshot 正文 |
| DTO 字段 | 完成 | `published_revision_id`、`has_unpublished_changes` |
| 单测与 build | 完成 | doccollection/doccreation/pkg/api 测试与 build 通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 发布快照 | 满足 | `TestDocumentPublishServesPublishedSnapshotToNonOwner` |
| AC-2 草稿隔离 | 满足 | owner edit 后非 owner 仍读旧 published markdown |
| AC-3 未发布变更状态 | 满足 | 单测断言 live markdown 编辑后 `has_unpublished_changes=true` |
| AC-4 下架 | 满足 | `TestDocumentUnpublishHidesPublicDocument` |
| AC-5 并发保护 | 满足 | `TestDocumentPublishRejectsStaleExpectedRevision` |
| AC-6 owner-only | 满足 | `TestDocumentPublishUnpublishRequireOwner` |
| AC-7 构建测试 | 满足 | `go test ./pkg/api/...` 与 `go build ./...` 通过 |

### 9. 验证证据汇总

- `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/doccollection` 通过。
- `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/doccreation` 通过。
- `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/...` 通过。
- `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go build ./...` 通过。
- `git diff --check` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 公共响应是否展示 `has_unpublished_changes` | 可能透露作者有未发布草稿 | 否 | primary/product 确认是否需要 owner-only 展示 |
| 未做真实 HTTP 冒烟 | handler 仅编译验证 | 否 | 前端接入或集成环境补 HTTP 冒烟 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 可进入 primary review。
- 发布条件: primary review 通过；确认公共 DTO 是否展示 `has_unpublished_changes`。
- 灰度建议: 先在测试环境发布少量文档，确认公共读不返回 live markdown。
- 监控观察点: 启动迁移日志、publish/unpublish 5xx、public document read 404/500 比例。

### 12. 后续待办

- 前端 Studio / Doc workbench 接入 publish/unpublish 与状态展示。
- 如产品决定隐藏公共侧 `has_unpublished_changes`，按 viewer 分流调整 DTO。

### 13. 最终结论

- 本次任务是否闭环: 已闭环，待 primary review。
- 如未闭环，阻塞点: 无。
