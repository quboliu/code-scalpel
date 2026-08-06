# 01 需求分析

## 文档信息

- Task ID: 202606010306-document-publish-closure
- 需求标题: Document 发布闭环：published 指针、公共读快照、publish/unpublish 与公共列表
- 日期: 2026-06-01
- 负责人: Codex
- 关联需求/工单: `docs/adr/0010-studio-user-creation-home.md`、`agentic/tasks/202606010014-studio-user-creation-home/03-design.md`

## 1. 需求背景

### 1.1 业务背景

Studio 创作资产采用“默认私有 + 显式 Publish”的可见性模型。DiagramSet 发布闭环已经在当前分支完成，Document 需要对称落地，但文档侧没有直接 `owner_id`，归属必须通过 `created_by` 与 `document_collections.owner_id` 双重校验。

### 1.2 触发原因

当前 Document 没有 `published_revision_id`，公共用户无法读取已发布文档快照，也没有公共 Articles 列表验证发布态。旧 `POST /doc-creation/drafts/:id/publish` 是 Export to Space 语义，不能复用为可见性发布。

### 1.3 当前痛点

- 文档没有发布指针，无法表达“公共可见的是哪一个 revision”。
- 非 owner 没有公共读路径，发布后也无法跨用户读取。
- live `documents.markdown` 可能领先于 `current_revision_id`，`has_unpublished_changes` 不能只看 revision 指针，必须按内容比较。
- 缺少 publish/unpublish API 与公共列表，无法验证“发布后可见、下架后不可见”的闭环。

## 2. 目标与非目标

### 2.1 目标

- 为 `documents` 增加 nullable `published_revision_id`，指向 `document_revisions(id)`。
- 新增 `POST /documents/:id/publish`，owner-only，支持可选 `expected_revision_id` 乐观并发。
- 新增 `POST /documents/:id/unpublish`，owner-only，清空发布指针。
- 扩展 `GET /documents/:id`：owner/collaborator 读 live；其他用户在已发布时读 published revision 快照；否则 404。
- 新增 `GET /public/documents`，跨用户列出已发布文档，支持分页与 title 搜索。
- DTO 增加 `published_revision_id` 与 `has_unpublished_changes`，并按 published revision 内容与 live markdown 比较。
- 增加后端单测覆盖公共快照、下架、并发冲突与 owner-only。

### 2.2 非目标

- 不改前端。
- 不改 Docker / compose / 部署脚本。
- 不改 Diagram 发布闭环。
- 不改旧 `PublishDraftToSpace` / Export to Space 语义与路由。
- 不新增 `documents.owner_id`，不改 Document 归属模型。

## 3. 用户故事（User Stories）

1. 作为文档作者，我希望 Publish 将当前正文冻结成公共快照，以便后续草稿编辑不会泄漏给公共读者。
2. 作为文档作者，我希望 Unpublish 能下架文档，以便公开内容可随时撤回。
3. 作为公共读者，我希望打开已发布文档时看到最后一次发布的正文，以便公共库内容稳定可读。
4. 作为协作者，我希望仍然通过单篇读接口看到 live 文档，以便协作语义不被公共快照覆盖。
5. 作为客户端，我希望响应中能看到 `has_unpublished_changes`，以便提示作者是否还有未发布草稿。
6. 作为后续 Articles 公共库开发者，我希望有 `/public/documents` 可分页列出已发布文档，以便前端可独立接入。
7. 作为后端维护者，我希望 publish 有乐观并发保护，以便过期客户端不会误发布旧认知下的版本。

## 4. 输入与输出

### 4.1 输入

- 用户输入: `POST /documents/:id/publish` 可选 JSON `{ "expected_revision_id": "<uuid>" }`；`POST /documents/:id/unpublish`；`GET /documents/:id`；`GET /public/documents?page=&page_size=&q=`
- 系统输入: 当前登录用户 ID、Document 主表 live markdown/content、`DocumentRevision` 快照。
- 依赖输入: `document_collections.owner_id`、`document_collaborators`、现有 auth middleware。

### 4.2 输出

- 页面/接口输出: DocumentResponse 增加发布指针与未发布变更状态；公共读返回 published snapshot 正文。
- 数据输出: `documents.published_revision_id` 设置或清空；必要时新增 `document_revisions` 快照。
- 日志/指标输出: 本片不新增业务指标；迁移沿用启动日志。

## 5. 影响范围

### 5.1 涉及模块

- `internal/models`
- `internal/bootstrap`
- `cmd/server`
- `pkg/api/doccollection`

### 5.2 涉及接口

- `GET /documents/:id`
- `POST /documents/:id/publish`
- `POST /documents/:id/unpublish`
- `GET /public/documents`
- 既有 document list/create/update 响应 DTO 字段扩展

### 5.3 涉及配置

- 无配置项变更。

### 5.4 涉及数据/存储

- `documents.published_revision_id uuid NULL`
- FK: `documents.published_revision_id -> document_revisions(id) ON DELETE SET NULL`
- 索引: `idx_documents_published_revision`

### 5.5 涉及部署/运维

- 需要服务启动时 AutoMigrate 后执行幂等迁移。
- 不执行 Docker、不执行 compose。

## 6. 约束条件

- 技术约束: 只改 Go 与迁移；使用现有 GORM 模式；测试使用现有 sqlite 单测夹具。
- 时间约束: 本片只做后端 Document 可见性/发布闭环。
- 兼容性约束: 不破坏 owner/collaborator live 读；不破坏旧 Export to Space。
- 安全/权限约束: owner 不匹配或不存在统一返回 404；collaborator 不能 publish/unpublish；公共读不得泄漏未发布正文。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 公共读误用主表 `markdown` | 未发布草稿泄漏 | 中 | 非 owner 分支强制加载 `published_revision_id` 指向的 revision，并覆盖正文为 `MarkdownSnapshot` |
| `has_unpublished_changes` 只看 revision 指针 | live markdown 领先 revision 时状态错误 | 高 | 批量加载 published revision，按 `MarkdownSnapshot != documents.markdown` 比较 |
| publish 快照重复创建 | revision 膨胀、状态难读 | 中 | 当前 revision 内容等于 live 内容时复用，否则创建新 revision |
| owner 判定绕过 collection owner | IDOR 风险 | 低 | publish/unpublish 复用 `findOwnedDocument` 双重归属语义 |
| 公共列表 N+1 | 公共库扩展后性能退化 | 中 | 列表批量加载 published revisions 后覆盖快照与计算 flag |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 发布快照 | 发布后非 owner `GET /documents/:id` 返回 200，正文等于发布时快照 | US-1, US-3 |
| AC-2 | 草稿隔离 | owner 修改 live markdown 后，非 owner 仍读旧快照，owner 读最新正文 | US-1, US-3, US-4 |
| AC-3 | 未发布变更状态 | 修改 live markdown 后 `has_unpublished_changes=true`，计算依据为 published snapshot 与 live markdown 内容比较 | US-5 |
| AC-4 | 下架 | unpublish 后非 owner 单篇读 404，公共列表不出现该文档 | US-2 |
| AC-5 | 并发保护 | `expected_revision_id` 过期时 publish 返回冲突错误，HTTP 映射 409 | US-7 |
| AC-6 | owner-only | collaborator 或其他用户 publish/unpublish 返回 not found，不改变发布状态 | US-4, US-7 |
| AC-7 | 构建测试 | `go test` 相关包与 `go build ./...` 通过 | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: `/public/documents` 本片按公共库语义注册为不需要 auth 的公开只读接口；不会返回未发布正文。
- 是否存在阻塞: 无。
