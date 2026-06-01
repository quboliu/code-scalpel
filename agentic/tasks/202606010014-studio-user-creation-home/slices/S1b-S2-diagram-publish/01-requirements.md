# 01 需求分析

## 文档信息

- Task ID: 202606010235-diagram-publish-closure
- 需求标题: Diagram 发布闭环：published 指针、公共读快照、publish/unpublish 与并发保护
- 日期: 2026-06-01
- 负责人: Codex
- 关联需求/工单: `docs/adr/0010-studio-user-creation-home.md`、`agentic/tasks/202606010014-studio-user-creation-home/03-design.md`

## 1. 需求背景

### 1.1 业务背景

Studio 的 Diagram 创作物默认私有。用户显式发布后，公共图库才可见，且公共图库必须展示最后一次发布的稳定快照。

### 1.2 触发原因

S1a 已完成 owner/public/visible scope 和跨用户 IDOR 收口，但 public scope 仍只包含 builtin，缺少用户 Diagram 的发布指针、发布接口和公共读快照语义。

### 1.3 当前痛点

- 用户 Diagram 无 `published_version_no`，无法表达“已发布版本”。
- DTO 当前直接返回主表 `source`，主表代表 owner 最新草稿，会把未发布编辑外泄给公共读者。
- 缺少 publish/unpublish 接口和 `expected_version_no` 并发保护。
- 前端无法通过 DTO 判断是否已发布、有无未发布改动。

## 2. 目标与非目标

### 2.1 目标

- 为 `diagram_sets` 增加 nullable `published_version_no`，表达未发布/私有与已发布版本。
- 扩展 Diagram public scope：builtin 或 `published_version_no IS NOT NULL`。
- 非 owner 公共读用户 Diagram 时返回 `DiagramSetVersion.TemplateBody` 中的已发布内容；owner 仍读取主表最新草稿；builtin 保持主表内容。
- 增加 `POST /diagrams/:id/publish` 与 `POST /diagrams/:id/unpublish`，限定 owner 操作，builtin 只读。
- publish 使用事务父行锁与 `expected_version_no` 做乐观并发，冲突映射为 409。
- DTO 暴露 `latest_version_no`、`published_version_no`、`has_unpublished_changes`。
- 增加服务层单测覆盖发布快照、下架、并发冲突、owner-only/builtin 只读。

### 2.2 非目标

- 不做 Document 发布。
- 不改前端。
- 不改 docker / compose。
- 不做与可见性无关的重构。
- 不提交 commit，等待 primary agent review。

## 3. 用户故事（User Stories）

1. 作为 Diagram owner，我希望发布当前图的稳定版本，以便其他用户只能看到我确认发布的内容。
2. 作为 Diagram owner，我希望后续编辑保持为私有草稿，以便公共图库不会实时暴露半成品。
3. 作为 Diagram owner，我希望下架已发布图，以便公共图库不再展示它。
4. 作为其他登录用户，我希望只能读取 builtin 或已发布 Diagram，以便不能越权访问他人的私有草稿。
5. 作为编辑器调用方，我希望 publish 带 expected version 并在过期时得到 409，以便不会误发布自己没确认过的新版本。
6. 作为前端调用方，我希望响应包含发布状态和未发布改动状态，以便界面可显示发布/未发布提示。

## 4. 输入与输出

### 4.1 输入

- 用户输入: Diagram ID；publish 请求的 `expected_version_no`。
- 系统输入: `diagram_sets.latest_version_no`、`diagram_sets.source`、`diagram_set_versions` 当前版本行。
- 依赖输入: 当前登录用户 ID。

### 4.2 输出

- 页面/接口输出: Diagram DTO，新增发布状态字段；publish/unpublish 返回更新后的 Diagram DTO。
- 数据输出: `diagram_sets.published_version_no` 被设置或清空；必要时新增 `diagram_set_versions` 快照。
- 日志/指标输出: 本片不新增专门日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `internal/models`
- `internal/bootstrap`
- `cmd/server`
- `pkg/api/diagramset`

### 5.2 涉及接口

- `GET /diagrams`
- `GET /diagrams/:id`
- `POST /diagrams/search`
- `GET /diagrams/:id/versions`
- `GET /diagrams/:id/versions/:versionId`
- `POST /diagrams/:id/publish`
- `POST /diagrams/:id/unpublish`

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- `diagram_sets.published_version_no INT NULL`
- 可选复合 FK: `(id, published_version_no)` -> `diagram_set_versions(diagram_set_id, version_no)`

### 5.5 涉及部署/运维

- 依赖 server 启动期 AutoMigrate 与 bootstrap migration。

## 6. 约束条件

- 技术约束: 只改 Go 与必要 migration；不得碰 Document / 前端 / docker。
- 时间约束: 本片必须形成可由 primary agent review 的最小闭环。
- 兼容性约束: builtin 仍全员可读、不可改删。
- 安全/权限约束: 跨用户 Get/Update/Delete 仍须 404；非 owner 不得读到未发布内容。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| public scope 扩展后版本接口泄漏未发布版本 | 非 owner 可列出草稿版本 | 中 | 非 owner 对用户发布图只允许读取 `published_version_no` 对应版本 |
| publish 时主表 source 尚未有版本行 | 发布指针无法指向稳定快照 | 中 | publish 事务内检测 latest 版本与主表 source，不一致或缺失时先创建快照版本 |
| 并发自动保存与发布交错 | 发布到用户未确认版本 | 中 | 事务锁父行，并校验 `expected_version_no` |
| 复合 FK 迁移重复执行 | 启动失败 | 低 | 使用 `IF NOT EXISTS` / `DROP CONSTRAINT IF EXISTS` 风格的幂等 SQL |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 发布快照 | 非 owner Get 已发布图返回发布版本内容；owner 后续编辑后非 owner 仍读旧发布内容，owner 读最新草稿 | US-1, US-2, US-4 |
| AC-2 | 下架 | unpublish 后非 owner Get 返回 404，List 不出现该图 | US-3, US-4 |
| AC-3 | 并发保护 | `expected_version_no` 过期时 publish 返回/抛出冲突错误，handler 映射 409 | US-5 |
| AC-4 | 权限 | publish/unpublish 仅 owner；跨用户按 404；builtin publish 按只读错误 | US-4 |
| AC-5 | DTO 状态 | 响应含 `published_version_no` 与 `has_unpublished_changes` | US-6 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 非版本化元数据（如 name/description/thumbnail）目前没有发布快照字段，本片优先保证 source 内容不外泄。
- 是否存在阻塞: 无。
