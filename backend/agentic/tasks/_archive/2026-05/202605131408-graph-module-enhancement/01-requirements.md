# 01 需求分析

## 文档信息

- Task ID: 202605131408-graph-module-enhancement
- 需求标题: 基于"代码图谱 = 城市地图"原型重塑 kg-visualizer 模块
- 任务分级: **P 级**（涉及公共图谱接口潜在变更、前端核心交互重塑）
- 日期: 2026-05-13
- 负责人: quboliu + AI Pair
- 关联需求/工单: 原型设计稿 `原型设计/图谱前端模块设计.html`（commit `d54c3ac`）

## 1. 需求背景

### 1.1 业务背景

- code-scalpel 当前已有图谱模块（`/codesets/[id]/graph`），基于 `@antv/g6` + Neo4j，已实现 6 种布局、9 类节点、搜索/过滤、右键菜单、批量操作、Undo/Redo、minimap、热力、分析面板（callers/callees/impact 等）、CFG 弹窗、Inline Catalog、Insights Sidebar、Graph Explain 等较完整的能力。
- 然而当前模块定位是"图谱浏览器"，**缺乏明确的认知锚点**：用户面对一张可能 800 个节点的图，缺少"我在哪 / 看到的是什么层级 / 下一步该往哪走"的引导。

### 1.2 触发原因

- 用户产出原型设计稿（`原型设计/图谱前端模块设计.html`，3416 行，14 个章节），重新定位本模块为：**"kg-visualizer 不是图谱浏览器，是代码城市导航仪"**。
- 原型用"地图 App"作为统一的隐喻框架，把图谱能力分解为 14 个对应地图 App 的能力域，其中 §1–§9 是地图 App 已有能力的代码版照搬，§10–§14 是代码图谱独有能力（时间演化 / 执行语义 / 多变体 / 质量维度）。
- 这次需求本质是**用户体验与心智模型的重塑**，而不是单纯的功能堆叠。

### 1.3 当前痛点

| 痛点 | 现状 | 用户感受 |
| --- | --- | --- |
| 缺少认知层级 | 一打开图谱就是 800 节点平铺，前端用 `showHierarchicalView` 但 zoom 语义不显式 | "信息太多，不知道先看哪" |
| 节点识别困难 | 9 种 node-type **只有颜色编码、无形状编码** | 色盲用户/快速浏览时难以一眼区分类型 |
| 缺少"导航"概念 | 有 callers/callees 但无 "A→B 路径 + 逐段引导" | 用户无法回答"这两个函数怎么连起来的" |
| 缺少收藏 | Inline Catalog 是只读列表，无星标/标签/分组 | 探索后无法保存常用入口，下次重新找 |
| 缺少时间维度 | 后端有 `:Snapshot` schema 但前端无时间轴 UI | 看不到代码"哪里最近很烫" |
| 缺少质量叠加 | 圈复杂度/覆盖率/smell/TODO 各自分散 | 没法在一张图上同时看到"危险区"和"健康区" |
| 缺少分支视角 | 只能看当前分支的图，无 main vs feature 对比 | 评审分支变更时无法直观看出图谱差异 |
| 移动端不可用 | 当前布局假定桌面端 | 无法在通勤路上快速查看 |

## 2. 目标与非目标

### 2.1 目标

**核心目标（必须满足）**：

- O1：建立 **"代码城市地图"** 的统一心智模型——所有交互术语、视觉语言、引导文案都向"地图 App"看齐。
- O2：实现原型 §1–§9 中**与现有能力差距最大的若干项**（具体由 03-design.md 确认）：
  - O2.1（§1 缩放层级）：建立明确的三档 zoom（Package / File / Function），每档严格节点上限。
  - O2.2（§2 POI 编码）：在颜色编码之上叠加**形状编码**（○▢◇◈⬡ 等），构成"形状 + 颜色"二维识别。
  - O2.3（§5 导航规划）：实现 A→B 最短调用路径 + 多路线 + turn-by-turn 引导。
  - O2.4（§8 收藏书签）：节点星标 + 标签分组 + 跨会话持久化。
- O3：保留并增强现有的代码独有能力（§10–§14 中至少落地 1 项）：
  - O3.1（候选）：§10 时间滑块 + 变更热力（依赖现有 :Snapshot schema）。
  - O3.2（候选）：§14 质量指标叠加（复杂度 / 覆盖率 / smell / TODO 多维同图叠加）。

**间接目标（争取满足）**：

- 移动端基本可用（§6）：至少保证 iPad/平板下可用。
- 文档与术语对齐：CONTEXT.md、ADR、组件命名向"地图"隐喻迁移。

### 2.2 非目标

- ❌ 不在本期内完整实现 §10–§14 全部 5 项（量级过大）。
- ❌ 不修改 Neo4j 已有 schema 与节点/边语义（除非补充非破坏性的属性字段）。
- ❌ 不重写 G6 渲染层（仍以 @antv/g6 为基础，新增能力通过 plugin / 自定义 shape / 上层组件实现）。
- ❌ 不引入新的图数据库或新的可视化库。
- ❌ 不强求 100% 还原原型 HTML 的视觉细节（原型是 SVG 静态示意，实际 G6 实现允许合理偏差）。
- ❌ 不处理多人实时协作（编辑/标注同步）相关能力。
- ❌ 不处理鉴权/权限模型变更（沿用现有项目级权限）。

## 3. 输入与输出

### 3.1 输入

- 用户输入：
  - 项目 id、节点搜索关键字、过滤条件、zoom level 切换、收藏标签、A/B 节点选择（用于导航）、时间轴位置（如做 §10）、质量指标维度（如做 §14）。
- 系统输入：
  - 现有 `/api/v1/projects/{id}/graph` 全量图（含分层抽样）。
  - `/graph/insights`、`/graph/analysis/*`、`/graph/cfg/*` 等分析接口。
  - 后续可能扩展：`/graph/route?from=&to=`、`/graph/quality`、`/graph/snapshots`、`/graph/bookmarks`。
- 依赖输入：
  - 现有 Neo4j 中节点的 file/start_line/qualified_name 等元信息。
  - 若做 §14：依赖 metrics 服务（复杂度、覆盖率等）当前可获取的指标源。

### 3.2 输出

- 页面/接口输出：
  - 重塑后的 `/codesets/[id]/graph` 页面（保留 URL，组件内部架构升级）。
  - 新增组件：ZoomLevelSwitcher、ShapeLegend、NavigationPanel、BookmarkPanel、（候选）TimelineSlider、QualityOverlayPanel。
  - 新增/扩展 API（视设计阶段决定）：route 计算、bookmark CRUD、quality 指标聚合。
- 数据输出：
  - 用户收藏的节点书签（持久化到 PostgreSQL，per-user × per-project）。
- 日志/指标输出：
  - 前端埋点：zoom 切换次数、导航请求次数、书签使用率，便于回看体验改进效果。
  - 后端日志：新增 route 计算接口的 latency / 命中率。

## 4. 影响范围

### 4.1 涉及模块

- **前端核心**：`web/app/src/app/(dashboard)/codesets/[id]/graph/`（page.tsx + 全部子组件）。
- **前端共享**：`web/app/src/components/kg-graph/`（GraphRenderer、NodeDetailPanel、AnalysisResultPanel、GraphContextMenu 等）。
- **前端 API client**：`web/app/src/lib/api.ts` 中的 `graph.*` 命名空间。
- **后端 API**：`pkg/api/graph/handler.go`、`service.go`、`dto.go`、`analysis_handler.go`。
- **后端图查询**：`pkg/graph/neo4j/client.go`、`analysis.go`、`writer.go`。
- **数据库**：PostgreSQL 新增 bookmark 表（若做 O2.4）；Neo4j schema 不变。
- **文档**：CONTEXT.md（术语迁移）、可能新增 ADR（如"采用地图隐喻作为图谱模块统一心智模型"）。

### 4.2 涉及接口

- **保留兼容**：`GET /api/v1/projects/{id}/graph`、`/graph/insights`、`/graph/analysis/*`、`/graph/cfg/*`。
- **新增（视范围而定）**：
  - `GET /api/v1/projects/{id}/graph/route?from=&to=&max_paths=` — A→B 路径与多路线
  - `GET|POST|DELETE /api/v1/projects/{id}/graph/bookmarks` — 书签 CRUD
  - `GET /api/v1/projects/{id}/graph/quality?dims=complexity,coverage` — 质量叠加
  - `GET /api/v1/projects/{id}/graph/timeline?from=&to=` — 演化时间轴
- **变更**：现有 `GET /graph` 可能新增 `zoom_level=L1|L2|L3` 与 `max_nodes` 联动（向后兼容：缺省按原行为）。

### 4.3 涉及配置

- 前端环境变量：无需新增。
- 后端配置：若做 route 计算，需评估 Neo4j 查询深度限制（避免 OOM），考虑在 `internal/config` 增加 `Neo4jRouteMaxDepth`。
- 监控配置：新增接口的 Prometheus 指标命名。

### 4.4 涉及数据/存储

- **PostgreSQL**：新增表 `graph_bookmarks(id, user_id, project_id, node_qname, label, tags, created_at)`（若做 O2.4）。
- **Neo4j**：不修改 schema；route 计算依赖现有 `:CALLS` 关系。
- **缓存**：复用 `insightsCache`、`drilldownCache` 模式，新增 `routeCache`、`qualityCache`。

### 4.5 涉及部署/运维

- 数据库迁移：若新增 bookmark 表，需提供 migration 脚本（gorm AutoMigrate 或显式 SQL）。
- 灰度：前端通过 feature flag 控制"新地图体验"开关（推荐先内测）。
- 部署脚本：无需变更（不涉及 docker-compose / k8s 拓扑变化）。

## 5. 约束条件

- **技术约束**：
  - 必须基于 @antv/g6 现有渲染层扩展，不引入新的图可视化库。
  - 必须复用 Neo4j 现有 schema，不破坏既有数据写入流程。
  - 前端必须保留现有的 Undo/Redo、批量选择、CFG、analysis panel 等已交付能力。
- **时间约束**：本期目标是落地 O1 + O2 全部 + O3 至少 1 项，时间上以单分支 worktree 完成可演示版本为准（不绑定具体日期）。
- **兼容性约束**：
  - 现有 URL 不能变（`/codesets/[id]/graph` 保留）。
  - 现有 API 端点不删不改返回结构，新能力以新端点或新参数提供。
  - 现有 InlineCatalog、Insights、Explain 面板继续可用。
- **安全/权限约束**：
  - 沿用项目级权限，bookmark 必须按 user 隔离。
  - route / quality / timeline 接口必须 inherit 现有权限校验。
- **可访问性**：形状 + 颜色二维编码必须满足色盲友好（不能仅靠颜色区分类型）。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 新心智模型与已习惯的 UI 用户冲突 | 学习成本 | 高 | 提供旧版入口或 feature flag，文档同步说明 |
| 14 个章节范围过大，单期难以全交付 | 进度失控 | 高 | 在 03-design.md 中明确分期，本期只承诺 O1+O2，O3 选 1 |
| Route 计算在大型仓库 Neo4j 查询慢/OOM | 接口超时 / 服务不可用 | 中 | 限制 max_depth、max_paths；查询前用 size 估算；超时降级 |
| 自定义 G6 shape 与现有 layout/事件 binding 冲突 | 渲染异常 / 交互失效 | 中 | 先在隔离 demo 验证；保留旧 shape 配置允许回退 |
| Bookmark 表 schema 后续演化困难 | 迁移成本 | 低 | 字段设计预留 tags/JSON metadata；写 ADR 记录决策 |
| 移动端 G6 触控适配不佳 | 体验降级 | 中 | 本期标注移动端为"可看不可改"，下期专项处理 |
| 时间维度（§10）依赖未来 snapshot 写入完整 | 功能空转 | 中 | 先做 UI 与接口，数据由后端按月度快照写入；接受首期 demo 用 mock 数据 |
| 文档/术语切换造成内部沟通混乱 | 协作成本 | 低 | 提供新旧术语对照表，CONTEXT.md 显式记录 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 三档缩放可用 | 在 graph 页面可显式切换 Package / File / Function 三档，每档节点数 ≤ 30（默认）且语义清晰 |
| AC-2 | 形状编码生效 | 9 类节点在视觉上能通过**形状**单独区分（截图灰度后仍可识别） |
| AC-3 | 导航规划可用 | 选定 A、B 两个函数节点，可在 2 秒内返回至少 1 条调用路径并以高亮+步骤面板形式呈现 |
| AC-4 | 收藏可用 | 用户可对任意节点加星，并在书签面板内分类查看；刷新页面后书签持久化 |
| AC-5 | 至少 1 项代码独有能力 | §10/§11/§14 中至少 1 项达到 demo 级可用（例如时间滑块拖动可看到节点高亮变化） |
| AC-6 | 现有能力无回归 | 现有的 callers/callees/impact 分析、CFG、Undo/Redo、minimap、explain 全部保持可用 |
| AC-7 | 不破坏现有接口 | 现有 `/graph` 等接口在不传新参数时返回结构 100% 一致（合约测试通过） |
| AC-8 | 可访问性 | 形状 + 颜色编码通过色盲模拟器（如 Sim Daltonism）检查节点仍可区分 |
| AC-9 | 性能不退化 | 800 节点全图首屏渲染时间不超过当前版本的 110% |
| AC-10 | 完整 5 份交付文档 | 01–05 全部产出，含 P 级附加章节（风险、回滚、灰度、监控） |

## 8. 结论

- **是否进入现状分析**：是。已并行完成现状分析素材收集（详见 02-current-state.md）。
- **需确认事项**（提交给用户在 03-design.md 阶段确认）：
  1. 本期 O3 选哪一项作为代码独有能力的 demo？候选：§10（时间）/ §11（热路径补全）/ §14（质量叠加）。
  2. 是否允许新增 PostgreSQL 表（用于 bookmark 持久化）？还是先放 localStorage？
  3. 是否启用 feature flag 隔离新体验？还是直接替换？
  4. 移动端形态本期是否纳入硬验收？
- **是否存在阻塞**：暂无。01–03 文档可在不与用户继续交互的情况下产出至草稿；进入实施前必须由用户确认上述 4 个决策点。
