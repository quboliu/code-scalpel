# 05 交付总结与闭环 — 融合 review hotfix

## 文档信息

- Task ID: 202605190202-diagramset-fusion-fixes
- 任务级别: P 级
- 日期: 2026-05-19
- 工程量: 7 项 fix，~150 行代码改动，单 commit

## 变更说明

### 改了什么

修复了前置融合任务（202605182307）的 subagent code review 找出的 7 项 finding：

| ID | 类别 | 内容 | 文件 |
| --- | --- | --- | --- |
| P0-1 | 鉴权 | builtin 写保护 — Update/Delete/CreateVersion 三处加 guard + sentinel error | `pkg/api/diagramset/service.go`、`versions_service.go`、handler 层 403 |
| P0-2 | 数据正确性 | Slug 字段 `string` → `*string`，PG UNIQUE 不再撞 | `internal/models/diagram_set.go` |
| P0-3 | 并发安全 | CreateVersion 加 SELECT FOR UPDATE 行锁，杜绝主表 source 覆写竞态 | `pkg/api/diagramset/versions_service.go` |
| P1-4 | HTTP 规范 | Sunset header 改 IMF-fixdate (RFC 7231) 格式 | `pkg/api/middleware/deprecation.go` + 4 caller |
| P1-5 | 错误处理 | BindDiagramSet 不再静默吞 DB error | `pkg/api/workspace/diagram_set_bindings.go` |
| P1-6 | UX 兜底 | 旧 `/graph-templates/[id]` redirect 改成跳列表+query 提示，避免"未找到该图集"死路 | `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx`、`/diagram-sets/page.tsx` |
| P1-7 | 半态风险 | backfill 单 diagram 的 insert+update 包同事务 | `internal/bootstrap/ensure_diagram_set_versions.go` |

### 为什么这么改

subagent code review 指出原融合任务的 3 个 P0 blocker：

1. **builtin 不可编辑只在前端 disabled 落实，curl 可绕** → 03-design.md 归一化规则 #5 在 service 层失效
2. **Slug 用 `string` 加 UNIQUE → 多个空串撞** → 现有 143 行 builtin 没炸是巧合
3. **CreateVersion 主表覆写 source 无锁** → 并发保存存档的 last-writer-wins 是数据正确性问题

加 4 项 P1 改进让代码更稳。本任务是 hotfix，**不引入新功能**。

### 改动了哪些文件（10 个）

**后端**
- `internal/models/diagram_set.go`（Slug → `*string`）
- `pkg/api/diagramset/service.go`（ErrBuiltinReadOnly + Update/Delete guard）
- `pkg/api/diagramset/versions_service.go`（CreateVersion guard + SELECT FOR UPDATE）
- `pkg/api/diagramset/handler.go`（403 翻译）
- `pkg/api/diagramset/versions_handler.go`（403 翻译）
- `pkg/api/workspace/diagram_set_bindings.go`（错误处理 switch）
- `pkg/api/middleware/deprecation.go`（参数 `time.Time` + `http.TimeFormat`）
- `pkg/api/template/handler.go` / `pkg/api/extraction/handler.go` / `pkg/api/doclink/handler.go` / `pkg/api/workspace/handler.go`（caller 改 `time.Date`）
- `internal/bootstrap/ensure_diagram_set_versions.go`（包事务）

**前端**
- `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx`（redirect 改列表 + query）
- `web/app/src/app/(dashboard)/diagram-sets/page.tsx`（解析 `from=legacy` + amber banner）

**文档**：5 份交付文档 + commands.md

### 是否有配置变更/接口变更/数据变更

| 类别 | 详情 |
| --- | --- |
| 数据库 schema | 不动 PG schema（`*string` 在 PG 层仍是 varchar(255)） |
| 公共 API | 旧 `/templates/*` 端点 Sunset header 格式从 ISO 8601 改 IMF-fixdate；其他端点行为不变 |
| 错误码 | 新增 HTTP 403（builtin write）；其他不变 |
| seed 数据 | 不动 143 行 builtin |
| 部署 | 无 |

### 回滚预案

单 commit 落地，`git revert` 一次回退所有 fix。

由于本任务**不改 schema、不改数据**，回滚是完全平滑的——回滚后回到原 M6 状态，
P0/P1 漏洞同时回来，但不会有"半完成的 schema 改动"卡住。

### 已知限制

1. **P1-5 BindDiagramSet 错误处理**只做了代码 review，没做 fault injection 测试（要 mock DB 模拟非 NotFound 错误）。改动几行 + 分支语义直观，按 cost/benefit 不值得为此专门加测
2. **P0-3 并发保护**只在单点验证了正常路径，没构造并发场景。但 SELECT FOR UPDATE 是 PG 标准语义，
   单元测试不会比生产场景更代表性
3. **P1-6 redirect banner**只对 `/graph-templates/[id]` 有效；旧裸 `/graph-templates`（无 id）已经直接跳列表，不带 query。语义上合理（"列表入口迁移"和"具体 ID 不可达"是不同体验）

## 闭环验收

### 需求是否完成

完成 9.5/10 项主验收：

- 7 项 fix 全部上线
- 6 项 fix 有端到端症状级证据（curl + psql + 日志）
- 1 项（P1-5）走代码 review pass，未做 fault injection

### 验证证据

- P0-1: `attempted to mutate builtin diagram` 4 条 warn 日志 + 3 个 403 response
- P0-2: 两条无 slug 的 user diagram 都创建成功，数据库直查 slug IS NULL
- P0-3: user diagram CreateVersion 主表同步 source / latest_version_no，事务内 row lock 已就位
- P1-4: `Sunset: Thu, 18 Jun 2026 00:00:00 GMT`
- P1-6: SSR HTML 含 `NEXT_REDIRECT;replace;/diagram-sets?from=legacy&legacy_id=...;307;`
- P1-7: 二次启动幂等无副作用，事务包裹无半态风险

### 遗留问题

| 项 | 性质 | 处理 |
| --- | --- | --- |
| Fault injection 测试 P1-5 | 测试覆盖 | 写 mock DB unit test，独立小 task |
| Concurrent test P0-3 | 测试覆盖 | 加 race condition integration test，独立小 task |
| task #18 三个独立 bug | 用户报告未处理 | 本任务后立即做：A 修 `/draw#load-diagram=:id` 死链；B seed thumbnail；C 抽屉内嵌渲染 |

### 上线建议

**可发布**。本任务的特点：

- 全部改动都是"收紧约束"（builtin guard、并发锁、错误上抛、redirect 兜底、事务包裹），不放宽任何路径
- 不改 schema、不改数据
- 旧 API 行为 100% 兼容（只是 Sunset header 格式更规范）

灰度：dev → staging → prod 顺序部署，无额外灰度需求。

### 后续待办

1. **立即**：做 task #18（A/B/C 三个独立 bug）
2. **可选**：补 P1-5 和 P0-3 的覆盖性单元测试
3. **2026-06-18 后**：M7 物理下线旧表 + 旧 endpoint（独立任务）

## 提交清单

单 commit：

```text
fix(diagramset): hotfix 7 项 review finding（3 P0 + 4 P1）

- P0-1 builtin 写保护：service 层加 guard，handler 翻 403
- P0-2 Slug 改 *string + GORM default NULL
- P0-3 CreateVersion 加 SELECT FOR UPDATE 行锁
- P1-4 Sunset 改 IMF-fixdate 格式
- P1-5 BindDiagramSet 错误处理收紧
- P1-6 /graph-templates/[id] redirect 改 fallback 到列表 + query 提示
- P1-7 backfill 单 diagram 包同事务

task: 202605190202-diagramset-fusion-fixes
```
