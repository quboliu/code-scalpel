# 03 方案设计

## 文档信息

- Task ID: 202606010353-studio-assets-aggregation
- 需求标题: Studio 跨类型聚合端点 GET /studio/assets
- 日期: 2026-06-01
- 负责人: Codex

## 1. 设计目标

- 用最小后端切片提供 owner-scoped 的 Studio 聚合列表。
- 复用 DiagramSet 与 Document 各自 service 的 owner 查询和发布态计算。
- 不新增 schema，不改变公共库与 publish/unpublish 行为。
- 保持接口响应稳定，便于后续前端接入。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | Studio service 直接用 DB 查询两类表 | 实现最少 | owner 规则容易与两侧 service 分叉 | 否 |
| B | 在 diagramset/doccollection service 暴露 owner-scoped 列表方法，Studio 只聚合 | owner 语义与既有模块一致，能复用发布态计算 | 需要改两个既有包 | 是 |
| C | 新增 studio catalog 读模型 | 大数据量分页性能最好 | 超出本片，需要 schema 与同步机制 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新建 `pkg/api/studio`，包含 service、handler、dto。
- 在 `pkg/api/diagramset` 新增 owner-scoped Studio 列表方法：只查 `owner_id=userID` 且 `source_kind <> builtin` 的图，按 `published_version_no` 派生 draft/published，并调用既有内容比对方法填 `HasUnpublishedChanges`。
- 在 `pkg/api/doccollection` 新增 owner-scoped Studio 文档列表方法：JOIN `document_collections`，只查 `documents.created_by=userID AND document_collections.owner_id=userID AND is_archived=false`，按 `published_revision_id` 派生 draft/published，并调用既有内容比对方法填 `HasUnpublishedChanges`。
- Studio service 根据 `type` 决定查 diagram/doc/all；根据 `status` 透传状态过滤；`q` 在两侧分别按标题字段模糊搜索。
- Studio service 将两侧结果映射为统一 `StudioAsset`，按 `updated_at DESC` 排序，再按 `page/page_size` 切片。
- 在 `pkg/api/router.go` 实例化并注册 `GET /studio/assets`。

### 3.2 选择理由

- 方案 B 对 access policy 最稳妥：Studio 不重新定义 ownership，只编排两侧已存在的领域服务。
- MVP 内存合并满足当前切片要求，且不引入早熟读模型。
- 新接口只读，不影响既有写路径和公共库。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 图侧 owner-scoped 列表 | AFK | — | US-1, US-2, US-5 | Studio 单测通过图资产隔离与发布态断言 |
| S-2 | 文侧 owner-scoped 列表 | AFK | — | US-1, US-2, US-5 | Studio 单测通过文档隔离、archived 排除与发布态断言 |
| S-3 | Studio 聚合 service/handler/dto | AFK | S-1, S-2 | US-1 至 US-5 | handler 单测覆盖 filters/q/pagination |
| S-4 | v1 路由注册与构建验证 | AFK | S-3 | US-1 | `go test` 与 `go build ./...` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 新增 Studio API 包 | 提供 `GET /studio/assets` |
| 代码（模块/接口级） | diagramset owner 列表方法 | 只返回当前用户非 builtin 图 |
| 代码（模块/接口级） | doccollection owner 文档列表方法 | 只返回当前用户非 archived 文档 |
| 接口 | 新增 authenticated GET | Query: `type/status/q/page/page_size` |
| 配置 | 无 | 不新增配置 |
| 部署 | 无 | 常规 Go 构建 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /api/v1/studio/assets`
- 鉴权: 必须登录。
- 请求:
  - `type`: `all` 默认，或 `diagram`、`doc`
  - `status`: `all` 默认，或 `draft`、`published`
  - `q`: 标题模糊搜索，可选
  - `page`: 默认 1
  - `page_size`: 默认 30，上限 100
- 响应:
  - `items`: 统一资产列表
  - `total`: 过滤后总数
  - `page`
  - `page_size`
- 兼容性: 新增接口，不改旧接口。

### 6.2 数据结构变更

- 不新增持久化结构。
- 新增 Go DTO:
  - `StudioAssetResponse`
  - `ListAssetsResponse`

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是，仅新增端点。
- 前端兼容: 现有前端不受影响。
- 数据兼容: 只读现有表。
- 部署兼容: 无新依赖。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| owner 过滤不一致 | 数据泄漏 | 两侧 service 提供 owner 列表；Studio 不直接复刻复杂规则 | 单测覆盖 B 用户、builtin、archived |
| 内存分页扩展性不足 | 大用户慢查询 | 代码注释标明 MVP，后续以 catalog 读模型替换 | 请求耗时、DB rows 扫描量 |
| invalid query 静默降级 | 前端误用难发现 | handler 对 `type/status` 返回 400 | 4xx 日志 |

## 9. 回滚方案

### 9.1 回滚条件

- 新端点导致构建失败、测试失败或发现 owner 泄漏。

### 9.2 回滚步骤

1. 移除 `pkg/api/studio`。
2. 移除 router 注册与 import。
3. 移除 diagramset/doccollection 新增 owner 列表方法。
4. 重新运行相关测试与 build。

### 9.3 回滚影响

- 仅新 Studio 聚合端点不可用；既有 diagram/document API 不受影响。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`

### 10.2 测试验证

- `go test ./pkg/api/studio ./pkg/api/diagramset ./pkg/api/doccollection`
- 必要时补跑 `go test ./...` 或相关更大范围。

### 10.3 冒烟验证

- 单测用 Gin router 调 `GET /api/v1/studio/assets`，验证返回 envelope、filters、q 与分页。

### 10.4 监控观察点

- 本片不新增监控。发布后可观察 endpoint latency 与错误率。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只改 Go，只做只读聚合端点、路由、单测。
- 需补充事项: 大数据量场景后续升级 catalog 读模型，不在本片。
