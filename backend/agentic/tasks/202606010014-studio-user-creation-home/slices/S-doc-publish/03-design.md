# 03 方案设计

## 文档信息

- Task ID: 202606010306-document-publish-closure
- 需求标题: Document 发布闭环：published 指针、公共读快照、publish/unpublish 与公共列表
- 日期: 2026-06-01
- 负责人: Codex

## 1. 设计目标

- Document 与 Diagram 发布语义对称：发布指向不可变快照，公共读只读发布快照。
- 尊重 Document 侧差异：owner 由 `created_by` + collection owner 双重校验；live markdown 是真源。
- 新接口最小化，不影响旧 Export to Space。
- 单测锁定公共快照隔离、unpublish、owner-only 与 optimistic concurrency。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | `documents` 增加 `published_revision_id`，公共读 JOIN revision 快照 | 复用现有 revision 模型；与 ADR 一致；可稳定公开最后发布版本 | 需要在 DTO 计算时额外加载 revision | 采用 |
| B | 发布时复制一份公共 Document 行 | 公共查询简单 | 引入双写与同步问题，破坏单文档身份 | 不采用 |
| C | 直接用 `current_revision_id` 代表发布版本 | schema 简单 | 无法表达草稿 revision 与 published revision 分离 | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- `documents.published_revision_id` nullable。`NULL` 代表未发布/私有；非空代表公共快照 revision。
- Publish owner-only，在事务中锁定文档行，校验 `expected_revision_id`（若请求携带）等于当前 `CurrentRevisionID`。
- Publish 先确保 live `documents.markdown/content` 有对应 revision：当前 revision 快照与 live 内容一致时复用，否则新增 `DocumentRevision`，再更新 `current_revision_id` 与 `published_revision_id`。
- Unpublish owner-only，在事务中清空 `published_revision_id`。
- `GET /documents/:id` 分流：
  - owner/collaborator：返回主表 live markdown/content，并计算发布状态；
  - 其他用户：若有 `published_revision_id`，加载 revision，用 `MarkdownSnapshot`/`ContentSnapshot` 覆盖正文；否则 404。
- `GET /public/documents` 查询所有 `published_revision_id IS NOT NULL` 文档，支持 page/page_size/q，批量加载 published revisions 后覆盖正文。
- `has_unpublished_changes` 统一用 live markdown 与 published revision markdown 比较：`published_revision_id == nil OR published.MarkdownSnapshot != documents.markdown`。

### 3.2 选择理由

- revision 快照是文档侧已有版本基建，能避免公共用户读取 live 草稿。
- 内容级比较能覆盖 live markdown 不 bump revision 的现实行为。
- owner-only 写路径继续使用现有双重归属校验，避免引入 `documents.owner_id` 双真源。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Schema 与迁移 | AFK | — | US-1, US-2 | model 编译，迁移 SQL 幂等 |
| S-2 | publish/unpublish 服务与路由 | AFK | S-1 | US-1, US-2, US-7 | owner-only、冲突单测 |
| S-3 | 单篇公共读快照分流 | AFK | S-1 | US-3, US-4, US-5 | 非 owner 读 published snapshot 单测 |
| S-4 | 公共列表与 DTO 状态 | AFK | S-1, S-3 | US-5, US-6 | public list 单测，批量 revision 计算 |
| S-5 | 构建与回归 | AFK | S-1..S-4 | 全部 | `go test` 与 `go build ./...` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Document model | 增加 `PublishedRevisionID` 与非持久化 `HasUnpublishedChanges` |
| 代码（模块/接口级） | doccollection service | 增加 publish/unpublish、public get/list、批量发布状态计算 |
| 接口 | `/documents/:id/publish`、`/documents/:id/unpublish`、`/public/documents` | 新增后端 API |
| 数据 | `documents.published_revision_id` | nullable FK + index |
| 文档 | `agentic/tasks/202606010306-document-publish-closure/*` | 记录分析、设计、验证与交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `POST /documents/:id/publish`
  - 请求: `{ "expected_revision_id"?: "uuid" }`
  - 响应: `DocumentResponse`
  - 错误: owner 不符/不存在 404；expected revision 冲突 409；非法 UUID 400
- 路径: `POST /documents/:id/unpublish`
  - 请求: 空 body
  - 响应: `DocumentResponse`
  - 错误: owner 不符/不存在 404
- 路径: `GET /public/documents`
  - 请求: `page`, `page_size`, `q`
  - 响应: 文档列表，正文为发布快照
- 路径: `GET /documents/:id`
  - 兼容 owner/collaborator live 读；新增非 owner published snapshot fallback。

### 6.2 数据结构变更

- `documents.published_revision_id uuid NULL`
- `idx_documents_published_revision`
- `fk_documents_published_revision`

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 既有响应增加字段，不删除字段。
- 前端兼容: 新字段 additive；旧调用不需要改。
- 数据兼容: nullable 列对旧数据无强制回填，旧文档默认未发布。
- 部署兼容: 启动期幂等迁移可重复执行；不需要 Docker 操作。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 迁移 FK 在旧数据异常时失败 | 服务启动失败 | `published_revision_id` 新列默认为 NULL，无旧脏值；迁移幂等 | 启动日志 `MigrateDocumentPublishedRevision` |
| 公共读泄漏 live markdown | 私有草稿外泄 | 非 owner 分支强制用 revision snapshot 覆盖 `Markdown`/`Content` | 公共读与列表响应抽样 |
| collaborator 被误授 publish 权限 | 非 owner 改可见性 | publish/unpublish 只走 owner helper，不走 readable helper | 404/409 比例，单测 |
| `has_unpublished_changes` 漏判 | UI 状态错误 | 按内容比较并在列表批量加载 revision | 单篇与列表单测 |

## 9. 回滚方案

### 9.1 回滚条件

- 发布接口出现错误发布或公共读泄漏 live 草稿。
- 迁移在生产环境启动失败。

### 9.2 回滚步骤

1. 回滚代码到上一版本，停止新增 publish/unpublish 与公共列表入口。
2. 如需立即下架所有用户文档，可执行 `UPDATE documents SET published_revision_id = NULL`。
3. 保留 nullable 列与 FK；后续修复版本可继续使用，无需破坏性 schema 回滚。

### 9.3 回滚影响

- 已创建的 `document_revisions` 快照会保留，不影响私有文档编辑。
- 清空发布指针会使公共文档暂时不可见。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`

### 10.2 测试验证

- `go test ./pkg/api/doccollection`
- 必要时扩大到 `go test ./pkg/api/...`

### 10.3 冒烟验证

- 单测覆盖 API 服务层核心症状：发布后公共读旧快照、下架后 404、过期 expected revision 冲突、collaborator 不能 publish/unpublish。

### 10.4 监控观察点

- 启动迁移日志。
- `GET /public/documents` 响应只出现 `published_revision_id` 非空文档。
- 非 owner `GET /documents/:id` 不返回 owner 的 live markdown。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只改 Go 与迁移；不改前端、Docker、Diagram、Export to Space。
- 需补充事项: 无。
