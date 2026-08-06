# 03 方案设计

## 文档信息

- Task ID: 202606010235-diagram-publish-closure
- 需求标题: Diagram 发布闭环：published 指针、公共读快照、publish/unpublish 与并发保护
- 日期: 2026-06-01
- 负责人: Codex

## 1. 设计目标

- 在 DiagramSet 上引入发布指针，让 public scope 能表达 builtin 或用户已发布图。
- owner 读写继续使用主表最新草稿；非 owner 公共读用户图时只返回已发布版本内容。
- publish/unpublish 端点提供 owner-only 的发布闭环。
- publish 在事务锁内校验 expected latest version，防自动保存并发导致误发布。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 主表加 `published_version_no`，公共读按需覆盖 DTO 的 source | 改动小，复用 `DiagramSetVersion`，符合 ADR 快照语义 | 非版本化元数据暂仍来自主表 | 采用 |
| B | 新建完整 published snapshot 表，保存 source/name/thumbnail 等全部字段 | 快照最完整 | 超出本片，只改 Diagram 后端的范围明显扩大 | 不采用 |
| C | 仅用 status 标记 published，不保存版本指针 | 实现简单 | 会暴露主表草稿，不符合 must-fix | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- `DiagramSet` 新增 nullable `PublishedVersionNo *int`。
- AutoMigrate 添加列；bootstrap migration 添加 `(id, published_version_no)` 到 `(diagram_set_id, version_no)` 的复合 FK。
- `publicScopeWhere` 改为 `source_kind='builtin' OR published_version_no IS NOT NULL`。
- Service 在 List/Get/Search 返回前，对“非 owner、非 builtin、published 指针存在”的行读取对应 `DiagramSetVersion`，用 `TemplateBody` 覆盖响应用的 `Source`。
- 版本读路径对非 owner 的用户已发布图只开放 `published_version_no` 对应版本，避免 ListVersions/GetVersion 泄漏未发布草稿版本。
- publish 事务流程：
  1. `SELECT ... FOR UPDATE` 锁 DiagramSet 父行。
  2. 校验非 builtin、owner 匹配。
  3. 校验 `expected_version_no == latest_version_no`，不匹配返回 `ErrVersionConflict`。
  4. 若 latest version 缺失或 `TemplateBody != source`，创建新 `DiagramSetVersion` 快照并更新 `latest_version_no`。
  5. 更新 `published_version_no` 指向要发布的版本。
- unpublish 事务流程：锁父行，校验 owner 与非 builtin，清空 `published_version_no`。
- Handler 新增 publish/unpublish 路由，错误映射：not found/owner 不符为 404；builtin 为既有只读错误；并发冲突为 409。

### 3.2 选择理由

- 复用既有 `DiagramSetVersion`，满足“公共库展示最后一次发布版本”的核心要求。
- 只扩展 S1a 预留的 public scope 接缝，避免重复散落 scope 判断。
- publish 时补快照，兼容当前 Create/Update 不一定创建版本的现实。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Schema 与 public scope | AFK | S1a 已完成 | US-4 | 单测 public List/Get 可见性 |
| S-2 | 公共读 published 快照 | AFK | S-1 | US-1, US-2, US-4 | 单测 owner 编辑后非 owner 仍读旧发布 source |
| S-3 | publish/unpublish API 与并发 | AFK | S-1, S-2 | US-1, US-3, US-5 | 单测 owner-only、builtin 只读、expected 过期冲突 |
| S-4 | DTO 状态字段 | AFK | S-1 | US-6 | 单测响应模型字段与 service 返回状态 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | DiagramSet 发布状态与服务逻辑 | 新增 publish/unpublish，公共读快照覆盖 |
| 接口 | 新增 `POST /diagrams/:id/publish`、`POST /diagrams/:id/unpublish` | publish 请求带 `expected_version_no` |
| 配置 | 无 | 不新增 env |
| 部署 | 启动期迁移 | AutoMigrate + bootstrap 复合 FK |
| 文档 | 本任务 01-05 与 commands | 按仓库纪律落盘 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `POST /diagrams/:id/publish`
- 请求: `{ "expected_version_no": <int> }`
- 响应: `DiagramSetResponse`
- 兼容性: 新增端点，不破坏旧调用。

- 路径: `POST /diagrams/:id/unpublish`
- 请求: 空 JSON 或无 body。
- 响应: `DiagramSetResponse`
- 兼容性: 新增端点，不破坏旧调用。

### 6.2 数据结构变更

- `diagram_sets.published_version_no INT NULL`
- DTO 新增 `latest_version_no`、`published_version_no`、`has_unpublished_changes`

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 旧 DTO 消费方可忽略新增字段。
- 前端兼容: 新字段为 additive。
- 数据兼容: 存量 user Diagram 默认 `published_version_no=NULL`，保持私有；builtin 仍由 `source_kind='builtin'` 公共可读。
- 部署兼容: server 启动时自动补列与 FK；不需要 docker 操作。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 非 owner 读到主表草稿 source | 私有内容泄漏 | Service 返回前按 viewer 覆盖 `Source` | API 响应中的 source |
| 版本接口泄漏草稿 | 私有版本泄漏 | 非 owner 仅开放 published 版本 | `/diagrams/:id/versions` |
| expected 校验不严 | 误发布自动保存后的新内容 | 父行锁内比较 `latest_version_no` | publish 409 比例 |
| 复合 FK 与现存数据不一致 | 启动迁移失败 | 先 nullable；publish 只写存在版本号 | server 启动日志 |

## 9. 回滚方案

### 9.1 回滚条件

- 发布接口导致严重错误，或迁移在目标环境失败。

### 9.2 回滚步骤

1. 回滚代码到上一版本。
2. 如需物理回滚 schema，先 drop `fk_diagram_sets_published_version`，再 drop `diagram_sets.published_version_no`。
3. 保留 `diagram_set_versions` 数据，不影响旧版本。

### 9.3 回滚影响

- 回滚后用户已发布状态不再被旧代码使用，公共图库退回 builtin-only。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`

### 10.2 测试验证

- `go test ./pkg/api/diagramset/...`

### 10.3 冒烟验证

- 本片不启动服务、不走 docker；以服务层单测覆盖发布快照、下架、并发、权限。

### 10.4 监控观察点

- 后续接入真实环境时观察 publish 409、404 与 server 启动迁移日志。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Diagram 后端、模型、启动迁移与服务层测试。
- 需补充事项: Diagram 的 name/description/thumbnail 尚未具备完整发布快照字段，本片只保证 `source` 内容按 published version 分流；如 primary agent 要求公共元数据也冻结，需要后续扩 schema。
