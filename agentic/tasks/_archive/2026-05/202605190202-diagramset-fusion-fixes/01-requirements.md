# 01 需求分析 — 融合任务 review hotfix

## 文档信息

- Task ID: 202605190202-diagramset-fusion-fixes
- 任务级别: **P 级**（涉及鉴权 / 权限 / 数据一致性正确性）
- 日期: 2026-05-19

## 需求背景

前置任务 [202605182307-merge-templates-into-diagramsets](../202605182307-merge-templates-into-diagramsets/)
完成了 templates(diagram) → diagram-sets 的融合，6 个 milestone 已 push。
随后跑了一次完整 subagent code review，找出：

- **3 个 P0 blocker**（鉴权 / 数据正确性 / 并发安全）
- **4 个 P1 改进**（HTTP 头规范 / 错误处理 / 兜底体验 / 半态风险）

本任务专项修复，**不引入新功能**。

## 7 项 finding

### P0-1 builtin 写保护缺失 (鉴权 P 级)

`pkg/api/diagramset/service.go:165 Update / :204 Delete` 与
`pkg/api/diagramset/versions_service.go:54 CreateVersion` 都没有 builtin guard。
任何登录用户能 curl 改 builtin 主表 source、删 builtin 行、给 builtin 加 v2。

03-design 的"builtin 不可编辑"约束只在前端 `disabled` 控件层落实，service 层裸跑。

旧 templates 体系有 `ErrTemplateNotAuthorized` 强校验；融合后被吃掉。

### P0-2 Slug 空串撞 UNIQUE (数据正确性)

`internal/models/diagram_set.go:62`：`Slug string uniqueIndex:idx_diagram_sets_slug`。
Go 零值是 `""`。当前 143 行 builtin 全部 slug=NULL 是因为 GORM 把 string 零值映射到 NULL
（PG 容忍多 NULL），但下次 user `POST /diagrams` 不带 slug → 写入 `''` → 第二条立刻 unique violation。
现在 builtin 没炸只是因为 backfill 用 raw GORM 写入跳过了空串 marshal。

### P0-3 CreateVersion 并发安全 (数据正确性)

`pkg/api/diagramset/versions_service.go:127-134` 事务里覆写主表 `source` 和 `latest_version_no`，
但没有行锁。两个用户同时保存存档时，version 表 unique (id, version_no) 保护住版本号，
但主表 `source` 是 last-writer-wins，没有冲突信号、没有版本对照。

### P1-4 Sunset header 格式不合规

`pkg/api/middleware/deprecation.go:29` 用 `"2026-06-18"` ISO 8601 字符串。
RFC 8594 要求 IMF-fixdate（HTTP-date）格式 `Wed, 18 Jun 2026 00:00:00 GMT`。
不会让 curl 看不懂，但 SDK / 监控工具不识别。

### P1-5 BindDiagramSet 静默吞错

`pkg/api/workspace/diagram_set_bindings.go:60-63`：
```go
if err := s.db.Where(...).First(&defaultVersion).Error; err == nil {
    versionID = &defaultVersion.ID
}
```

DB 连接断、表损坏等 error 也被吞，binding 仍然成功插 `version_id=NULL`。
应该只在 `gorm.ErrRecordNotFound` 时 nil，其他 error return。

### P1-6 graph-templates/[id] redirect 兜底

`web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx:12` 把 `templateId`
当 `diagram_set_id` 复用。旧 templates 表 0 行，但旧 URL 书签可能仍带过来——这些 UUID 在
diagram_sets 表里 100% 不存在，用户看到"未找到该图集"，不知道根因是"ID 失效"。

应该改为：先看新表是否有该 id，存在 → 跳详情；不存在 → 跳列表 + query 提示。

### P1-7 backfill 半态风险

`internal/bootstrap/ensure_diagram_set_versions.go:60`：循环里
```go
db.Create(&v1)
db.Model(&ds).Update("latest_version_no", 1)
```
两条独立 SQL。如果在中间 server 崩，留下"v1 已建、latest_version_no 仍 = 0"的半态。
下次启动 skip v1（因为存在）→ 永远不再补 latest_version_no。

## 目标

- 全部 7 项 finding 在本任务关闭
- 每项产出可验证的症状级证据（curl 403 / psql 行状态 / build 编入 / log 见 warn 行）
- 不变更前端用户感知（builtin 编辑行为仍然 disabled；保存存档仍可用；redirect 仍走 RSC）
- 不修改 schema（仅 Slug 字段在 Go 层从 `string` → `*string`，对 PG 透明）

## 非目标

- 不补 extractions / doclinks 的 `/diagram-sets/*` 镜像（仍延后）
- 不改 deprecation 策略（30 天冷却期不变）
- 不动 task #18 的 A/B/C 三个 bug（融合 review 后再做）

## 影响范围

| 层 | 文件数 | 改动性质 |
| --- | --- | --- |
| 后端 service | 4 个 | 加 guard、加锁、改错误处理 |
| 后端 middleware | 1 个 | Sunset 输出格式改 |
| 后端 model | 1 个 | Slug 字段类型 |
| 后端 bootstrap | 1 个 | 包事务 |
| 前端 page | 1 个 | redirect fallback |
| schema | 0 | 不动 PG schema |
| 数据 | 0 | 不动现有 143 行 builtin |

## 约束条件

- 遵循 CLAUDE.md「调试纪律」：每个 fix 必须配可观测的症状级证据
- builtin 写保护：要在 service 层加 guard 不在 handler 层（避免 handler 级遗漏）
- 错误码：builtin 写保护返回 HTTP 403（已存在的 `ErrAlreadyBound` 用 409；403 表示"知道你是谁，但禁止"）
- 不破坏现有 6 个 commit 的可独立回滚性：本任务作为**第 7 个 commit**追加

## 验收标准

| # | 项 | 通过条件 |
| --- | --- | --- |
| 1 | PATCH /diagrams/<builtin-id> | 403 + 主表未变 |
| 2 | DELETE /diagrams/<builtin-id> | 403 + 行未删 |
| 3 | POST /diagrams/<builtin-id>/versions | 403 + version 未插 |
| 4 | POST /diagrams（不带 slug 创建两条 user diagram） | 都 201，无 unique violation |
| 5 | 已有的 user diagram 走 createVersion | 仍 200，并发场景未引入新故障 |
| 6 | curl /templates 响应头 | `Sunset: <RFC 1123 GMT>` 格式 |
| 7 | Bind 时模拟 DB error | 上抛 500，不再静默吞 |
| 8 | /graph-templates/<uuid-not-in-db> | 跳 /diagram-sets 列表，URL 带 query 提示 |
| 9 | Backfill 单条事务 | 测试用例：插 v1 + update 同一事务，中间打断 SQL 看回滚生效 |
| 10 | 整体回归 | M1-M6 原 21 项验收清单仍全过，无回归 |

## 风险评估（P 级附加）

| # | 风险 | 概率 | 影响 | 缓解 |
| --- | --- | --- | --- | --- |
| 1 | Slug 改 `*string` 影响 GORM 反序列化 / JSON 输出 | 中 | 中 | 字段 tag 加 `omitempty`，输出仍是 `"slug": "value"` 或省略，不破坏前端 |
| 2 | builtin guard 太严，正常 user 也被拦 | 低 | 中 | guard 条件严格判断 `SourceKind == DiagramSourceBuiltin`，单测覆盖 user / builtin 双路径 |
| 3 | SELECT FOR UPDATE 引入死锁 | 低 | 中 | 单行锁（按 id 升序无序问题）；事务范围小 |
| 4 | Sunset 改格式打破现有 SDK | 极低 | 低 | 当前无下游 SDK 依赖此 header（M6 刚上线），可直接改 |
| 5 | backfill 事务化在 143 行循环里慢 | 极低 | 低 | 每行一次小事务，开销远低于网络 IO |

## 回滚方案

`git revert <commit>` 单步回滚整个 hotfix。回滚后回到原 M6 状态。

由于本任务**不改 schema、不改数据**，回滚是完全平滑的。
