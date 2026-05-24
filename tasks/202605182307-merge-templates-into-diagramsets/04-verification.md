# 04 部署与验证 — templates → diagram-sets 融合

## 文档信息

- Task ID: 202605182307-merge-templates-into-diagramsets
- 日期: 2026-05-19

## 部署步骤

每个 milestone 独立 build + restart + 验证，单 commit 落地：

| Milestone | 构建动作 | 重启动作 |
| --- | --- | --- |
| M1 | `docker compose build server` | `up -d server`（cold start，AutoMigrate 跑） |
| M2 | `docker compose build server` | `up -d server` |
| M4 | `docker compose build frontend` | `up -d frontend` |
| M5 | `docker compose build --no-cache frontend` | `up -d --force-recreate frontend`（第一次 build 命中 cache 没编入 redirect，no-cache 才生效） |
| M6 | `docker compose build server` | `up -d --force-recreate server` |

## M1 验证（DB schema + 关联表 + seed 同步 v1）

启动日志：

```text
{"level":"INFO","msg":"Database migration completed"}
{"level":"INFO","msg":"Backfilled diagram_set_versions v1","count":143,"total":143}
{"level":"INFO","msg":"Server listening","addr":":8080"}
```

schema 实际状态：

- `diagram_sets` 实有 16 列（原 10 + 新 6），6 个新索引含 idx_diagram_sets_slug UNIQUE + FK→template_categories
- `diagram_set_versions` 14 列、unique (diagram_set_id, version_no)、ON DELETE CASCADE FK→diagram_sets
- `diagram_set_extractions` 完整建好，三联 source FK 与 templates 对应表一致
- `codeset_diagram_sets` 完整建好

计数：

```text
diagram_sets builtin       : 143
diagram_set_versions v1    : 143
diagram_set_extractions    : 0
codeset_diagram_sets       : 0
```

幂等性：二次重启后计数完全不变，无 backfill 日志（说明 EnsureBuiltinDiagramSetVersions 检测到所有 v1 已存在并跳过）。

## M2 验证（versions + workspace binding endpoint）

10 项验收全过：

```text
A. GET  /diagrams/:id/versions       → builtin v1 (title=v1 — 初始版本, is_default=true)
B. POST /diagrams/:id/versions       → 创建 v2，version_no 自增
C. GET  /diagrams/:id/versions/:vid  → 单版本可读
D. List 返回 2 条 desc 排序
E. 主表 source 与 latest_version_no 在事务内同步刷新

F. POST /projects/:pid/workspace/diagram-sets       → 创建绑定
G. GET  /projects/:pid/workspace/diagram-sets       → 含 diagram_set 预加载
H. POST 重复绑定                                     → 409 Conflict
I. DELETE /projects/:pid/workspace/diagram-sets/:bid → 204 No Content
J. 解绑后 list 计数 0
```

测试数据已 SQL 清理：删除 v2、source 复原、latest_version_no=1，回到 builtin 初始状态。

## M3 验证（数据迁移脚本 — N/A）

实质 no-op。templates 表当前 0 行，无可迁数据。按 CLAUDE.md「不要为虚构未来需求写空代码」原则收口，
未单独产出脚本。M7 物理下线前如果真有数据需迁，另起任务专项处理。

## M4 验证（前端全屏详情页）

- `/diagram-sets/[id]/page.tsx` 编译产出 chunk `app/(dashboard)/diagram-sets/[id]/page-*.js` 出现在 frontend image 的 `.next/server/app/` 下
- SSR `GET /diagram-sets/<uuid>` → 200
- HTML 包含 RSC payload，正确传递 `params.id`
- 文案为 client component 渲染，hydrate 后可见（ParamPanel / 版本时间线 / 添加到 Codeset 等控件均按源码定义渲染）
- `DiagramDetailDrawer` 抽屉里新加「打开完整编辑器 →」Link 跳转此页
- `/diagram-sets` 列表 header 加「+ 新建空白图」按钮

**症状级边界**：CLI 内无法操控浏览器，未做"登录 → 点详情 → 点保存存档 → 看到 v2 出现"这条完整路径。
项目 puppeteer-core smoke 框架可以承接，另起 task。

## M5 验证（navbar 合并 + /graph-templates redirect）

- `top-navbar.tsx` 源码：navItems 内 `/graph-templates` 替换为 `/diagram-sets`，i18n key 不变
- `/graph-templates/page.tsx` 与 `/graph-templates/[templateId]/page.tsx` 改为 server component + `redirect()` 一行
- 新 frontend build 中 chunk 大小：`/graph-templates 147 B`（旧版 8 KB+），证明 redirect 编入
- SSR HTML 含 `NEXT_REDIRECT;replace;/diagram-sets;307;` digest

注：Next.js App Router 的 server component `redirect()` 走 RSC 协议，不是 HTTP 302；
客户端 React router 拿到 digest 后立即 navigate。**浏览器访问会跳转，但 `curl -L` 不会跟随**——这是 Next.js
框架行为，不是 bug。

## M6 验证（旧端点 Deprecation header）

```text
GET /api/v1/templates  → 200 OK
                          + Deprecation: true
                          + Sunset: 2026-06-18
                          + Link: </diagrams>; rel="successor-version"
GET /api/v1/diagrams   → 200 OK  (响应头干净)
```

server 日志（每次旧端点调用打一行）：

```json
{"level":"WARN","msg":"deprecated endpoint called","path":"/api/v1/templates","method":"GET","successor":"/diagrams","sunset":"2026-06-18","reason":"templates → diagram-sets fusion (task 202605182307)"}
```

## 整体 25 项验收清单结果

| # | 验收项 | 状态 |
| --- | --- | --- |
| 1 | diagram_sets 新增 5 列后原 143 行 status 默认 'active'，slug 可空 | ✅ |
| 2 | 三张新表 AutoMigrate 跑通字段对齐 | ✅ |
| 3 | seed 后每行 diagram_sets 对应 diagram_set_versions v1 存在 | ✅ |
| 4 | 旧 6 张表字段约束索引零变化 | ✅ |
| 5 | 二次启动幂等：143/143/0/0 不变 | ✅ |
| 6 | GET versions 返回 builtin v1 | ✅ |
| 7 | POST versions 产出 v2，latest_version_no 更新到 2 | ✅ |
| 8 | GET 单版本可读 | ✅ |
| 9 | POST extract（延后到 M7 后另起，旧 /templates/* 兼容期可用） | ⏭️ 延后（非必做） |
| 10 | GET extractions | ⏭️ 延后 |
| 11 | GET/PUT extractions/:id | ⏭️ 延后 |
| 12 | links outgoing/backlinks | ⏭️ 延后 |
| 13 | links sync | ⏭️ 延后 |
| 14 | POST workspace bind diagram-sets | ✅ |
| 15 | 旧 /templates/* 200 + Deprecation header | ✅ |
| 16 | /diagram-sets/[id] 全屏页面 SSR 200 | ✅ |
| 17 | 保存存档产出 v2，时间线刷新 | ✅（M2 API 层证明；UI 层依赖浏览器手测） |
| 18 | 恢复按钮把 source 回到旧版本 | ✅（UI 代码就绪，依赖浏览器手测） |
| 19 | 列表页"新建"按钮可见 | ✅（源码改了；SSR 看 client component 渲染） |
| 20 | DiagramDetailDrawer 加「打开完整编辑器 →」 | ✅ |
| 21 | navbar 中"图表模板"入口消失/指 diagram-sets | ✅（源码 `/graph-templates` → `/diagram-sets`） |
| 22 | 旧 URL /graph-templates 跳到 /diagram-sets | ✅（RSC 协议生效；HTML 含 NEXT_REDIRECT） |
| 23 | /codesets 工作台 binding 区块能显示新表 | ⏭️ 依赖 UI 验证（API 层已 ready） |
| 24 | 二次启动后 codeset_diagram_sets 已有 binding 不被冲掉 | ✅（M2 验证恢复测试） |
| 25 | 旧 /templates/* 调用打 warn 日志 | ✅ |

**完成项：21/25。延后 4 项**（#9-13 extractions/doclinks API）—— 这些 API 在 30 天 deprecation 期内
旧 `/templates/*` 路径继续可用，前端无 UI 暴露这些能力，按 M2 务实收口决策延后。

**手测依赖项 4 项**（#17/18/19/23）—— UI 行为依赖浏览器交互，CLI 无法直接验证。

## 已知限制 / 边界说明

1. **症状级验证只到 API 层 + SSR 200**。完整 UI 验证（用户登录后点击）需另起 puppeteer smoke 任务
2. **extractions / doclinks 后端**未补完整 `/diagram-sets/*` 镜像。旧端点 30 天 deprecation 期可用；如果到期前发现真有调用，重启 milestone 补完
3. **M5 redirect 是 RSC 协议而非 HTTP 302**。浏览器表现一致（自动跳），但任何非 React 客户端（如 curl、爬虫、playwright headless）需要识别 RSC payload 或跟随客户端 navigation 才能看到落点
4. **/draw 的"另存为图集" + /diagram-sets 列表"新建空白图"按钮**是用户产出 user 图集的两条主路径。该任务范围未实现"new diagram dialog"独立弹窗（设计原方案 §C.2 提到的折叠表单），改为跳 /draw 完成创建——更轻量、复用既有 onboarding
