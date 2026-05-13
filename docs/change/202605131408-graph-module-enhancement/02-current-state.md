# 02 现状分析

## 文档信息

- Task ID: 202605131408-graph-module-enhancement
- 日期: 2026-05-13
- 关联需求文档: [01-requirements.md](01-requirements.md)

## 1. 现状概览

code-scalpel 图谱模块当前定位为"代码图谱浏览器"，前端基于 `@antv/g6` v5，后端 Go 服务通过 Neo4j 5 + PostgreSQL 双库提供数据。核心链路完整，分析能力丰富，但缺少明确的认知层级与"导航"语义。

整体技术栈：

| 层 | 技术 | 关键文件 |
| --- | --- | --- |
| 路由 / 页面壳 | Next.js App Router | `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`（535 行） |
| 渲染 | @antv/g6 v5 | `web/app/src/components/kg-graph/GraphRenderer.tsx`（329 行） |
| 状态机 | React hooks | `web/app/src/components/kg-graph/useGraphState.ts`（约 490 行） |
| API client | TS + fetch | `web/app/src/lib/api.ts`（`graph.*` 命名空间：1276–1492） |
| 后端 handler | Gin | `pkg/api/graph/handler.go`（689 行）、`analysis_handler.go` |
| 业务层 | Go | `pkg/api/graph/service.go`（1540 行） |
| 图查询 | neo4j-go-driver v5 | `pkg/graph/neo4j/client.go`（3006 行）、`analysis.go` |
| 持久化 | Neo4j 5（图）+ PostgreSQL（元数据） | — |

## 2. 关键代码路径与数据流

### 2.1 主页面入口

- 路由：`/codesets/[id]/graph`
- 文件：`web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`
- 上游集成：从 dashboard 进入；与 workbench / file-browser 无直接耦合。

### 2.2 子组件清单（`_components/`）

| 组件 | 职责 |
| --- | --- |
| `GraphToolbar.tsx` | 顶部工具栏：搜索、过滤、reset、热力、insights、catalog、布局切换、导出、minimap、undo/redo |
| `NodeDetailPanel.tsx` | 右侧节点详情面板 |
| `EdgeDetailCard.tsx` | 边详情卡片 |
| `AnalysisResultPanel.tsx` | 分析结果面板（callers/callees/impact/implementations/...） |
| `GraphContextMenu.tsx` | 右键菜单（展开/折叠/聚焦/CFG/隐藏 + 6 类分析触发） |
| `CFGModal.tsx` | 函数控制流图弹窗 |
| `GraphExplainPanel.tsx` | LLM 解释当前可见子图（SSE 流式） |
| `GraphStatsSidebar.tsx` | 右侧统计与 insights 侧栏 |
| `InlineCatalogPanel.tsx` | 内联分类目录面板 |
| `GraphLegend.tsx` | 图例 |
| `GraphBreadcrumb.tsx` | 面包屑 |

### 2.3 渲染层（GraphRenderer）

- 文件：`web/app/src/components/kg-graph/GraphRenderer.tsx`
- 6 种布局（GraphRenderer.tsx:61–73）：
  - `dagre-TB`、`dagre-LR`、`force`(d3-force)、`circular`、`radial`、`grid`
- 通过 `forwardRef` 暴露 `GraphRendererHandle`（GraphRenderer.tsx:42–55）：`focusElement / setElementState / getGraph / rerender / exportAsDataURL / setLayout`。
- 节点 → G6 转换：`toG6Nodes`（GraphRenderer.tsx:80–95），形状只用 `rect / diamond / circle` 三种。
- 高亮、minimap、brush-select、右键菜单事件均已就绪。

### 2.4 状态机（useGraphState）

- 文件：`web/app/src/components/kg-graph/useGraphState.ts`
- 关键操作：`loadData`、`expandNode`、`collapseNode`、`showNode`、`showHierarchicalView`、`handleOverflowClick`。
- **`showHierarchicalView`（useGraphState.ts:284–336）**：当前的"层级抽象"实现，逻辑为：
  1. Layer 1：选 `MAX_HORIZONTAL` 个 top-degree Package；超出的归入 `packages-overflow` 虚节点。
  2. Layer 2：对每个 Package，沿 `CONTAINS` 边取 top-degree 的 Class/Struct/Interface/File/Function。
  3. Fallback：无 Package 时退化为 top-degree 节点列表。
- **这是 2 层抽象，不是原型要求的 3 档 zoom（Package → File → Function）**。`MAX_HORIZONTAL` 是每层节点上限，但没有明确语义的"我在第几档"指示。
- Undo/Redo：通过 `bumpWithHistory` 维持 30 步历史栈。

### 2.5 节点类型样式表

- 文件：`web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts`（NODE_TYPE_STYLES：78–93）
- 当前 14 种类型 → G6 shape 映射只用 3 种几何形状：

| Type | shape | color |
| --- | --- | --- |
| Package | diamond | #7c3aed |
| File | rect | #64748b |
| Class | rect | #2563eb |
| Struct | rect | #0891b2 |
| Interface | diamond | #8b5cf6 |
| Function | circle | #059669 |
| Method | circle | #16a34a |
| Variable | circle | #d97706 |
| Constant | circle | #ea580c |
| Enum | diamond | #dc2626 |
| TypeAlias | rect | #6366f1 |
| Field | circle | #f59e0b |
| Parameter | circle | #78716c |
| BasicBlock | rect | #e11d48 |

**与原型差距**：

- 原型规划 9 种独立形状（圆/方/菱形/六边形/带缺口菱形/三角/星等），当前只有 3 种。
- 颜色调色板与原型完全不同：原型 Package=#5B8FF9（蓝），现状 Package=#7c3aed（紫）等。

### 2.6 API client（`api.ts` `graph` 命名空间）

| 方法 | 端点 | 行号 |
| --- | --- | --- |
| `graph.get` | `GET /projects/:id/graph?max_nodes=` | api.ts:1277 |
| `graph.insights` | `GET /projects/:id/graph/insights` | 1279 |
| `graph.drilldown` | `GET /projects/:id/graph/insights/drilldown` | 1281 |
| `graph.catalogSummary` | `GET /projects/:id/graph/catalog/summary` | 1289 |
| `graph.catalogEntities` | `GET /projects/:id/graph/catalog` | 1291 |
| `graph.entityRelations` | `GET /projects/:id/graph/catalog/entity/:id/relations` | 1299 |
| `graph.fileGraph` | `GET /projects/:id/graph/file?path=` | 1301 |
| `graph.query` | `POST /projects/:id/graph/query`（Cypher） | 1303 |
| `graph.qa` / `qaStream` | `POST /projects/:id/graph/qa`（SSE） | 1308 / 1314 |
| `graph.explainStream` | `POST /projects/:id/graph/explain`（SSE） | 1359 |
| `graph.cfg` | `GET /projects/:id/graph/cfg?function_id=` | 1408 |
| `graph.packageGraph` | `GET /projects/:id/graph/packages` | 1411 |
| `graph.packageStructure` | `GET /projects/:id/graph/packages/:name/structure` | 1413 |
| `graph.analysis.packages` | `/graph/analysis/packages` | 1418 |
| `graph.analysis.packageContents` | `/graph/analysis/package-contents` | 1422 |
| `graph.analysis.entityDetail` | `/graph/analysis/entity` | 1427 |
| `graph.analysis.fileDeclarations` | `/graph/analysis/file-declarations` | 1429 |
| `graph.analysis.imports` | `/graph/analysis/imports` | 1431 |
| `graph.analysis.transitiveDeps` | `/graph/analysis/transitive-deps` | 1436 |
| `graph.analysis.circularDeps` | `/graph/analysis/circular-deps` | 1441 |
| `graph.analysis.callers` | `/graph/analysis/callers` | 1443 |
| `graph.analysis.callees` | `/graph/analysis/callees` | 1448 |
| **`graph.analysis.callPath`** | **`/graph/analysis/call-path?from=&to=&max_depth=`** | **1453** |
| `graph.analysis.callHotspots` | `/graph/analysis/call-hotspots` | 1458 |
| `graph.analysis.impact` | `/graph/analysis/impact` | 1462 |
| `graph.analysis.implementations` | `/graph/analysis/implementations` | 1467 |
| `graph.analysis.interfacesOf` | `/graph/analysis/interfaces-of` | 1469 |
| `graph.analysis.fieldAccess` | `/graph/analysis/field-access` | 1471 |
| `graph.analysis.writeConflicts` | `/graph/analysis/write-conflicts` | 1473 |
| **`graph.analysis.complexity`** | **`/graph/analysis/complexity`** | **1475** |
| **`graph.analysis.deadCode`** | **`/graph/analysis/dead-code`** | **1482** |
| `graph.analysis.coupling` | `/graph/analysis/coupling` | 1486 |
| `graph.analysis.goroutines` | `/graph/analysis/goroutines` | 1488 |
| **`graph.analysis.snapshots`** | **`/graph/analysis/snapshots`** | **1490** |

**关键发现**：

- §5 导航规划所需的 `callPath` 后端已就绪（含 `max_depth` 参数），前端只缺导航 UX。
- §11 调用链分析的 `callHotspots / circularDeps / deadCode` 数据已可拿到。
- §14 质量指标的 `complexity / coupling` 数据已可拿到（覆盖率与 lint smell 暂未见独立端点）。
- §10 时间维度的 `snapshots` 列表已可拿，但具体 snapshot diff / drift 数据需进一步评估。
- §8 收藏书签**没有任何前后端接口**——需要新增。

### 2.7 后端图查询与 schema

- 客户端：`pkg/graph/neo4j/client.go`（3006 行），其中 `GetProjectGraph` 使用分层抽样（行约 71–102）：15% 包、10% 接口、20% 结构体、25% 方法、剩余函数。
- 迁移脚本：`pkg/graph/neo4j/migration.go`，定义 v1 索引、v2 Snapshot 索引、v3 全文索引。
- 节点类型（Neo4j 标签）：`:Package`、`:Interface`、`:Struct`、`:Method`、`:Function`、`:Snapshot` 等。
- 关系类型：`CALLS`、`CONTAINS`、`DEFINES`、`IMPLEMENTS`、`READ`、`WRITE` 等。
- Service 层：`pkg/api/graph/service.go` 内置 `insightsCache`、`drilldownCache` 两个内存缓存（约 70–75），但**未见显式 eviction 实现**——长时间运行可能 OOM，本任务不会主动放大该风险，但新增 `routeCache / qualityCache` 时需要带 TTL。

### 2.8 现有图谱页面交互能力盘点

| 能力 | 现状 | 与原型差距 |
| --- | --- | --- |
| 节点搜索 | ✅ | 与原型 §4 一致 |
| 包过滤 | ✅ | OK |
| 布局切换（6 种） | ✅ | 已覆盖原型 §3 推荐的 4 种 |
| 节点详情面板 | ✅ | OK |
| 边详情卡片 | ✅ | OK |
| 右键菜单 | ✅ | OK |
| Undo/Redo | ✅（30 步） | OK |
| Minimap | ✅ | OK |
| Brush-select / 批量操作 | ✅ | OK |
| 节点聚焦动画 | ✅ | OK |
| PNG/SVG 导出 | ✅ | OK |
| Inline Catalog | ✅ | OK |
| Insights Sidebar | ✅ | 部分覆盖 §11 |
| Graph Explain Panel（LLM） | ✅（SSE） | 部分覆盖 §9（更接近"图谱解读"，未做 turn-by-turn） |
| 热力图模式 | ✅ | 部分覆盖 §11 |
| CFG 弹窗 | ✅ | OK |
| 分析面板（6 类） | ✅ | OK |
| 三档 zoom（City/District/Building） | ❌ | **缺：当前是 2 层抽象，无显式 zoom level 切换** |
| 形状编码（9 种独立形状） | ⚠️（只有 3 种几何形状） | **差距大：需要补足 6 种以上自定义形状** |
| 导航规划（A→B 最短路径 + turn-by-turn） | ⚠️（后端有 callPath，前端无 UX） | **缺前端体验** |
| 收藏书签（持久化） | ❌ | **完全缺失** |
| 语音引导 / 路径逐段说明 | ⚠️ | Explain 有，turn-by-turn 步骤化呈现缺 |
| 时间滑块 + 变更热力 | ❌ | 后端有 snapshots，前端无 |
| 质量指标多维叠加 | ⚠️（complexity/coupling 数据有，叠加可视化无） | **缺前端叠加层** |
| Git 分支并排 diff | ❌ | 后端、前端均无 |
| 移动端适配 | ❌ | 不可用 |

## 3. 数据流 / 调用链

### 3.1 全图加载

```
User 进入 /codesets/[id]/graph
  → page.tsx 调用 api.graph.get(projectId, maxNodes=800)
  → handler.go: GetProjectGraph (限定 max_nodes ∈ [1, 5000]，默认 500)
  → service.go: GetProjectGraph（命中 cache 或调用 neo4j.Client）
  → neo4j/client.go: 分层抽样 Cypher 查询
  → 返回 GraphData { nodes, edges }
  → page.tsx 调用 useGraphState.loadData
  → loadData 末尾自动调用 showHierarchicalView（默认 2 层缩略）
  → GraphRenderer 接收 visibleNodes + extraG6Nodes 渲染
```

### 3.2 节点操作

```
点击节点 → onNodeClick → page.tsx setSelectedNode → NodeDetailPanel 显示
双击节点 → expandNode(nodeId, depth=1) → 揭示 1-hop 邻居
右键节点 → onNodeContextMenu → GraphContextMenu 触发：focus / expand / collapse / hide / analysis / CFG
分析触发 → api.graph.analysis.<kind> → AnalysisResultPanel 显示并可"合并入主图"
```

### 3.3 LLM 路径

```
graph.qaStream / explainStream → SSE 流回 → 前端逐 token 渲染
```

## 4. 与本次需求的耦合关系

| 原型章节 | 相关现有代码 | 改造范围 |
| --- | --- | --- |
| §1 缩放层级 | `useGraphState.showHierarchicalView`、page.tsx zoom 控制 | 需要从 2 层升级为显式 3 档（Package/File/Function），加 ZoomLevelSwitcher 组件 |
| §2 POI 编码 | `_lib/types.ts` NODE_TYPE_STYLES + `GraphRenderer.toG6Nodes` | 注册 G6 自定义 shape（六边形、菱形带缺口、圆圈带 token 等），改写形状映射 |
| §3 图层切换 | `GraphRenderer.resolveLayout` | 增加文案/分组：把现有 6 种布局按"地图图层"重新分组并加视觉引导 |
| §4 地图交互 | 现有右键菜单 + brush select | 加 "star/bookmark" 按钮、长按 = 收藏的语义 |
| §5 导航规划 | `api.graph.analysis.callPath`（已存在） | 新增 NavigationPanel 组件 + 步骤面板 |
| §6 手机操作 | 当前 page.tsx 用桌面 grid 布局 | 加响应式布局；本期可选 |
| §7 层级抽象 | `MAX_HORIZONTAL` 常量 | 改为 per-zoom-level 上限，每档 30 节点 |
| §8 收藏书签 | 无 | 全新：前端 BookmarkPanel + 后端 bookmark API + PostgreSQL 表 |
| §9 语音引导 | `explainStream`（接近但非 turn-by-turn） | 复用 explainStream 协议，但要把输出按步骤拆分 |
| §10 代码演化 | `api.graph.analysis.snapshots`（已存在） | 新增 TimelineSlider + 后端 snapshot diff API |
| §11 调用链分析 | `callHotspots / circularDeps / deadCode` | 改 Insights Sidebar 增加"热路径/死代码"专项视图 |
| §12 影响分析 | `analysis.impact`（已完整） | 仅需视觉重塑（N-hop 圈、变更集导出） |
| §13 分支拓扑 | 无 | 全新；本期非目标 |
| §14 质量指标叠加 | `complexity / coupling` 已存在 | 新增 QualityOverlayPanel + 叠加渲染层 |

## 5. 已知问题

1. **缓存清理缺失**：`insightsCache / drilldownCache` 长时间运行有 OOM 风险（service.go 内未见 eviction）。本任务新增缓存需带 TTL 与 LRU。
2. **形状映射粗糙**：当前 14 种类型只用 3 种几何形状，原型要求 9 种独立形状。
3. **缩略层级不显式**：`showHierarchicalView` 是 2 层逻辑，但 UI 上没有"现在是 City/District/Building"的指示器。
4. **色板与原型不一致**：现有色彩搭配（紫蓝色为主）与原型（Google-blue 蓝绿黄红为主）差异较大；若改色板，需评估对老用户视觉记忆的破坏。
5. **`showHierarchicalView` 依赖 `MAX_HORIZONTAL` 常量**：未来三档需要不同上限策略，常量需重构为函数 / 配置。
6. **大图性能未量化**：800 节点首屏渲染时间无基线数据，需在 04-verification 阶段建立 baseline。

## 6. 可能受影响的上下游

- **上游**：dashboard 顶部导航在 `web/app/src/app/(dashboard)/codesets/[id]/` 下统一引入；改造图谱页时不变动导航。
- **下游**：CFG、workbench、file-browser 与图谱模块**无直接代码耦合**——他们各自独立。改造图谱不会破坏这些模块。
- **横向**：i18n 在 `web/app/src/lib/i18n.tsx`；新组件文案需走 i18n 路径。
- **后端横向**：若新增 bookmark 表，需要在 `internal/db` / `internal/model` 添加 model；保持现有 migration 流程一致。
- **部署**：docker-compose 无需变动（沿用现 postgres + neo4j）。

## 7. 结论

- 现有图谱模块**功能厚度高、API 覆盖广**，但**心智模型与视觉语言距离"地图 App"较远**。
- 大部分需求所需的后端数据已存在（callPath / snapshots / complexity / coupling / deadCode / hotspots），改造**重心在前端体验与新增书签相关的少量后端**。
- 后端潜在新增：bookmark CRUD + snapshot diff（如做 §10）。Neo4j schema 不需要变更。
- 现有交互能力（Undo/Redo、analysis、CFG、explain 等）必须保留，所有改造以"叠加 + 重塑"为主，避免推倒重建。
- 可以进入 **03-design.md** 做方案设计与候选对比。
