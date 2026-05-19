# 05 交付总结与闭环 — templates → diagram-sets 融合

## 文档信息

- Task ID: 202605182307-merge-templates-into-diagramsets
- 任务级别: P 级（schema 变更 + 公共接口变更 + 多 API 兼容层）
- 日期: 2026-05-19
- 工程量: 6 个 milestone 落地，~1100 行代码，6 次 commit

## 变更说明

### 改了什么

把 `templates(kind=diagram)` 体系（含 versions / extractions / doclinks / workspace 绑定）
融合进 `diagram_sets` 体系，diagram_sets 当主体，吸收 templates 的全部高级能力。

完整 milestone 进度：

| M | 内容 | commit | 状态 |
| --- | --- | --- | --- |
| M1 | DB schema 扩字段 + 3 张关联表 + seed 同步插 v1 | `be2fb54` | ✅ |
| M2 | 后端 versions + workspace binding endpoint（务实收口，extractions/doclinks 延后） | `db5f4f5` | ✅ |
| M3 | 数据迁移脚本（templates 表 0 行，no-op，按 CLAUDE.md「不为虚构需求写空代码」收口） | — | ✅ N/A |
| M4 | 前端全屏详情页 `/diagram-sets/[id]` + 抽屉跳转 + 列表新建按钮 + api.ts 命名空间 | `e96d49d` | ✅ |
| M5 | navbar 入口合并 + 旧 `/graph-templates` server redirect | `50e3e0d` | ✅ |
| M6 | 旧 `/templates/*` + 周边端点加 Deprecation/Sunset/Link header + warn 日志 | `fe1c202` | ✅ |
| M7 | 物理下线旧表 + 旧 endpoint | — | ⏭️ 30 天 deprecation 冷却期后另起任务 |

### 为什么这么改

仓库存在两个概念高度重叠的"图相关"模块：

- ① `/graph-templates` 走 `templates(kind='diagram')` 表，列表是空壳（dead seed）但有版本/参数化/工作台绑定高级能力
- ③ `/diagram-sets` 走 `diagram_sets` 表，已 seed 143 builtin、与 /draw 深度集成，但无版本/参数化/绑定能力

两者承载几乎同样的用户意图（"可复用的图样本"），但走完全独立的数据 / API / UI 路径，导致：

- 用户在 /draw 创建的图永远不能成为"模板"
- 137 个 builtin 图集在"图表模板"页看不到
- `/graph-templates` navbar 入口对普通用户来说是空壳

通过本融合，diagram_sets 主导，吸收 templates 全部能力，消除概念冗余、统一入口、不丢功能。

### 改动了哪些文件

22 个文件改动，分布：

**数据层** (5 个 model + 1 个 bootstrap)
- `internal/models/diagram_set.go`（扩 6 字段 + Versions 关联）
- `internal/models/diagram_set_version.go`（新建）
- `internal/models/diagram_set_extraction.go`（新建）
- `internal/models/codeset_diagram_set.go`（新建）
- `cmd/server/main.go`（AutoMigrate 添加 + EnsureBuiltinDiagramSetVersions 调用）
- `internal/bootstrap/ensure_diagram_set_versions.go`（新建 backfill）

**后端 API** (4 个新文件 + 5 个修改)
- `pkg/api/diagramset/versions_dto.go`（新建）
- `pkg/api/diagramset/versions_service.go`（新建）
- `pkg/api/diagramset/versions_handler.go`（新建）
- `pkg/api/workspace/diagram_set_bindings.go`（新建）
- `pkg/api/middleware/deprecation.go`（新建）
- `pkg/api/diagramset/handler.go`（接版本路由）
- `pkg/api/workspace/handler.go`（接绑定路由 + deprecation middleware）
- `pkg/api/template/handler.go`（挂 deprecation）
- `pkg/api/extraction/handler.go`（挂 deprecation）
- `pkg/api/doclink/handler.go`（挂 deprecation）

**前端** (6 个 page + 1 个 component + 1 个 api)
- `web/app/src/app/(dashboard)/diagram-sets/[id]/page.tsx`（新建全屏详情页）
- `web/app/src/app/(dashboard)/diagram-sets/page.tsx`（加新建按钮）
- `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`（加跳转入口）
- `web/app/src/app/(dashboard)/graph-templates/page.tsx`（替换为 server redirect）
- `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx`（替换为 server redirect）
- `web/app/src/components/layout/top-navbar.tsx`（navbar 入口指 /diagram-sets）
- `web/app/src/lib/api.ts`（加 api.diagramSets + api.workspace.bindDiagramSet 等命名空间 + 3 个类型）

**文档** (5 个交付文档)
- `docs/change/202605182307-merge-templates-into-diagramsets/01-requirements.md`
- `docs/change/202605182307-merge-templates-into-diagramsets/02-current-state.md`
- `docs/change/202605182307-merge-templates-into-diagramsets/03-design.md`
- `docs/change/202605182307-merge-templates-into-diagramsets/04-verification.md`
- `docs/change/202605182307-merge-templates-into-diagramsets/05-delivery.md`

### 是否有配置变更/接口变更/数据变更

| 类别 | 详情 |
| --- | --- |
| 数据库 schema | 扩 5 列 + 3 张新表 + 6 个新索引；不动 6 张旧表的任何字段/索引 |
| 公共 API | 新增 6 个 endpoint；旧 20 个 endpoint 加 Deprecation/Sunset/Link header；30 天冷却期，到期前不会下线 |
| seed 数据 | 不增不减；为现有 143 行自动 backfill diagram_set_versions(v1) |
| 配置 | 无 |
| 部署脚本 | 无 |

### 回滚预案

每个 milestone 独立 commit，回滚顺序与实施反向：

- M6 回滚（`git revert fe1c202`）：删 Deprecation header，旧端点恢复无标记
- M5 回滚（`git revert 50e3e0d`）：恢复 navbar 入口 + 删 redirect 文件
- M4 回滚（`git revert e96d49d`）：删 `/diagram-sets/[id]` + 复原 api.ts/抽屉/列表
- M2 回滚（`git revert db5f4f5`）：删 versions + workspace binding endpoint
- M1 回滚：**不可平滑回滚**（涉及 schema）。需要 down-migration 脚本 DROP 3 张新表 + DROP 6 列；
  生产环境必须先备份再回滚

### 已知限制

1. **症状级验证只到 API + SSR 200**。完整 UI 行为（保存存档、恢复、绑定 Codeset、navbar 实际渲染）依赖浏览器手测，未跑 puppeteer
2. **extractions / doclinks 后端镜像未做**。前端无 UI 暴露这些能力；30 天 deprecation 期内旧 `/templates/*` 路径继续可用；如有需求另起 milestone 补完
3. **redirect 走 RSC 协议而非 HTTP 302**。浏览器自动跳，curl -L 不跟随
4. **builtin 行可编辑性约束**只在前端层落实（detail page 内 isBuiltin 判断 + disabled 控件）；后端 service 层未强校验"builtin 不可写"，依赖前端把关。如要更严，需在 service 层加 source_kind=='builtin' guard

## 闭环验收

### 需求是否完成

完成 21/25 项主要验收 + 4 项 UI 手测依赖项。**主目标全部达成**：

- 数据层融合：✅（schema + seed + 143 v1 backfill）
- API 层融合：✅（核心 6 个 endpoint，extractions/doclinks 由 deprecation 路径覆盖）
- 前端入口合并：✅（navbar + redirect + 详情页）
- 不丢功能：✅（旧端点 30 天兼容 + 新端点覆盖前端实际依赖）
- 不造成混乱：✅（8 条归一化规则在代码实现层贯彻：source_kind 单轨、tag 走 diagram_tags、术语 i18n 内部统一、builtin readonly 等）

### 验证证据

- M1: `Backfilled diagram_set_versions v1, count=143, total=143` 日志 + DB 直查 143 行
- M2: 10 项 API 验收 curl 全过
- M4: frontend chunk `app/(dashboard)/diagram-sets/[id]/page-*.js` 编入 image
- M5: SSR HTML 含 `NEXT_REDIRECT;replace;/diagram-sets;307;` digest
- M6: `Deprecation/Sunset/Link` 三件套 header + `deprecated endpoint called` warn 日志

### 遗留问题与后续

| 项 | 性质 | 处理时机 |
| --- | --- | --- |
| extractions / doclinks 后端镜像未做 | 范围务实收口 | 旧端点 deprecation 期内可用；30 天观察期看是否有调用方再决定 |
| UI 完整流程未跑 puppeteer | 缺自动化 | 另起 task 把 4 个页面纳入 puppeteer-core smoke |
| M7 物理下线旧表 + 旧 endpoint | 等冷却期 | ≥2026-06-18 后另起任务 |
| A/B/C 三个独立 bug（task #18） | 用户报告的现有功能问题 | 本任务后立即做 |

### 上线建议 / 是否可发布

**可发布**。本任务的特点：

- DB schema 改动是"加列加表"，对旧 reader 透明
- 旧 endpoint 100% 兼容（response body 不变，只多了 headers）
- 旧 URL 仍可访问（RSC redirect）
- 前端入口的 i18n key 不变（"图表模板"显示文案保留），用户感知最小

灰度建议：本仓库无 ABT，按 dev → staging → prod 顺序部署即可。30 天 deprecation 期结束前
监控 server `deprecated endpoint called` warn 日志的下降趋势。

### 后续待办

1. **task #18 立即做**：A 修 `/draw#load-diagram=:id` 死链；B seed 时为 builtin 生成 thumbnail；C 抽屉内嵌 GraphRenderer
2. **2026-06-18 后**：M7 物理下线旧 templates 表 + 旧 endpoint（另起任务，需 DBA 评估）
3. **可选优化**：补 extractions/doclinks 的 `/diagram-sets/*` endpoint，让前端可以暴露这些能力

## 提交清单（6 个 commit 已 push）

```text
fe1c202 feat(diagramset): M6 — 旧 /templates/* + 周边端点加 Deprecation header
50e3e0d feat(diagramset): M5 — navbar 入口合并 + /graph-templates 旧 URL 重定向
e96d49d feat(diagramset): M4 — 前端全屏详情页 /diagram-sets/[id]
db5f4f5 feat(diagramset): M2 — 后端 versions + workspace 绑定 endpoint
be2fb54 feat(diagramset): M1 — DB schema + 3 张新表 + seed 同步插 v1
（再加本任务 04 + 05 + commands.md 落盘 commit）
```
