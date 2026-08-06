# 01 需求分析

## 文档信息

- Task ID: 202606010353-studio-assets-aggregation
- 需求标题: Studio 跨类型聚合端点 GET /studio/assets
- 日期: 2026-06-01
- 负责人: Codex
- 关联设计: `docs/adr/0010-studio-user-creation-home.md`、`agentic/tasks/202606010014-studio-user-creation-home/03-design.md`

## 1. 需求背景

### 1.1 业务背景

Studio 是当前用户「我的创作」之家，按当前登录用户聚合本人创作的 DiagramSet 与 Document。Studio 本身不是新的内容容器，不持有所有权，只提供跨类型只读视图。

### 1.2 触发原因

Diagram 与 Document 已完成发布指针与 owner 访问控制闭环。本片需要补上后端只读聚合端点，供后续 Studio 前端页读取「我的创作」列表。

### 1.3 当前痛点

- 图与文档分别由不同 API 列表读取，缺少统一列表项。
- 现有公共库列表包含 builtin 或他人已发布内容，不符合「我的创作」语义。
- Studio 需要按类型、发布状态、标题搜索和分页获取当前用户资产。

## 2. 目标与非目标

### 2.1 目标

- 新增 authenticated 的 `GET /studio/assets`。
- 只返回当前用户本人创作：图按 `owner_id = userID` 且排除 builtin；文档按 `documents.created_by = userID AND document_collections.owner_id = userID` 且排除 archived。
- 支持 `type=all|diagram|doc`、`status=all|draft|published`、`q` 标题模糊搜索、`page`/`page_size` 分页。
- 统一输出 `kind`、`id`、`title`、`engine`、`status`、`has_unpublished_changes`、`updated_at`、`created_at`。
- 复用图/文两侧已有发布态与 `has_unpublished_changes` 计算。

### 2.2 非目标

- 不做前端 Studio 页面。
- 不做 Label。
- 不修改 publish/unpublish 语义或公共库可见性逻辑。
- 不引入新的 Studio ownership 表或 catalog 读模型。
- 不使用 Docker，不访问网络，不提交 commit。

## 3. 用户故事（User Stories）

1. 作为登录用户，我希望在一个端点看到自己创建的图和文档，以便 Studio 可以展示「我的创作」。
2. 作为登录用户，我希望列表不包含 builtin 模板或他人的创作，以便私人创作不会互相泄漏。
3. 作为登录用户，我希望按类型、发布状态和标题搜索筛选，以便快速找到目标创作。
4. 作为登录用户，我希望分页返回 total/page/page_size，以便前端可以稳定渲染列表与分页控件。
5. 作为登录用户，我希望看到每个资产是否有未发布改动，以便判断是否需要重新发布。

## 4. 输入与输出

### 4.1 输入

- 用户输入: query 参数 `type`、`status`、`q`、`page`、`page_size`。
- 系统输入: auth middleware 注入的当前 `userID`。
- 依赖输入: `diagram_sets`、`diagram_set_versions`、`documents`、`document_collections`、`document_revisions`。

### 4.2 输出

- 页面/接口输出: `GET /api/v1/studio/assets` JSON 列表。
- 数据输出: 不写入数据。
- 日志/指标输出: 沿用现有 Gin middleware，无新增指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/diagramset`
- `pkg/api/doccollection`
- `pkg/api/studio`
- `pkg/api/router.go`

### 5.2 涉及接口

- 新增 `GET /api/v1/studio/assets`。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 只读现有表，不新增表、不迁移 schema。

### 5.5 涉及部署/运维

- 常规后端构建发布，无额外部署步骤。

## 6. 约束条件

- 技术约束: 只改 Go；必须通过 `go build ./...` 与相关 Go 测试。
- 时间约束: 本片只做后端 MVP，聚合分页可内存完成。
- 兼容性约束: 不破坏现有 diagram/document API 响应。
- 安全/权限约束: owner 过滤必须严格，不得泄漏他人私有、未发布或公共已发布内容到「我的」列表。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Studio 自行拼 SQL 导致 owner 语义与两侧 service 分叉 | 可能泄漏数据或漏数据 | 中 | 在 diagramset/doccollection service 暴露 owner-scoped 列表方法，Studio 只做聚合 |
| 内存合并分页在大数据量下性能不足 | 大用户资产很多时响应变慢 | 中 | 明确标注 MVP 取舍，后续可升级 catalog 读模型 |
| published 状态与生命周期 status 混淆 | published/draft 返回错误 | 中 | status 仅从 published 指针派生，不读取生命周期 `status` |
| SQLite 单测与 PostgreSQL 模糊搜索语法差异 | 测试无法覆盖 q | 中 | 使用 `LOWER(title/name) LIKE ?`，兼容 SQLite 与 PostgreSQL |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 聚合本人图和文档 | 用户 A 调接口只看到 A 的 DiagramSet 与 Document | US-1 |
| AC-2 | owner 隔离 | 不返回用户 B 的资产、不返回 builtin 图、不返回 archived 文档 | US-2 |
| AC-3 | 类型与状态过滤 | `type` 与 `status` 按 query 正确筛选 | US-3 |
| AC-4 | 标题搜索 | `q` 命中图 name 或文档 title | US-3 |
| AC-5 | 分页 total | `total` 为过滤后的全量数，`items` 按 page/page_size 截取 | US-4 |
| AC-6 | 发布态与未发布改动 | `status` 从发布指针派生，`has_unpublished_changes` 复用内容比对结果 | US-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，本片边界明确。
- 是否存在阻塞: 无。
