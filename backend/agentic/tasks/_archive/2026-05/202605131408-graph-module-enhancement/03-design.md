# 03 方案设计

## 文档信息

- Task ID: 202605131408-graph-module-enhancement
- 任务分级: **P 级**（含本文档"高风险附加要求"小节）
- 日期: 2026-05-13
- 关联文档: [01-requirements.md](01-requirements.md)、[02-current-state.md](02-current-state.md)
- 状态: **已确认（2026-05-13 用户在 §10 决策点对 1–4 全部按推荐项确认）**

## 1. 总体设计原则

1. **叠加 + 重塑，不推倒**：现有 G6 渲染层、useGraphState 状态机、analysis 后端全部保留；新能力以**新组件 + 新参数 + 新 hook**形式叠加。
2. **后端动得越少越好**：能复用已有的 `callPath / complexity / coupling / deadCode / snapshots` 等端点就不新增。
3. **前端要"会说人话"**：所有新增交互都必须能用一句"地图 App 里这是什么"映射；如果映射不出，说明该能力不属于"地图隐喻"，应放进 §10–§14 的"代码独有"分组。
4. **可灰度可回退**：用前端 feature flag 隔离"新地图体验"，旧入口保留至少一个版本。
5. **可访问性优先**：颜色 + 形状二维编码必须满足色盲（截图灰度后仍可区分）。
6. **性能不退化**：800 节点全图首屏时间不超过当前版本的 110%（AC-9）。

## 2. 范围与分期

### 2.1 本期承诺范围（Phase 1）

| 模块 | 原型章节 | 必交付内容 |
| --- | --- | --- |
| M1. 三档缩放 + 上限策略 | §1 + §7 | ZoomLevelSwitcher 组件，City/District/Building 三档显式切换，每档 ≤ 30 节点 |
| M2. 形状 + 颜色二维编码 | §2 | 9 种 G6 自定义 shape；色板向原型靠拢（保留兼容旧色作为开关） |
| M3. 导航规划 UX | §5 | NavigationPanel + StepList，复用后端 `callPath` |
| M4. 收藏书签 | §8 | 节点星标 + 标签 + 后端 `bookmark` API + PostgreSQL 表 |
| M5. 现有能力保留 | §3/§4/§11/§12 | 全部已有面板继续可用，无回归 |
| M6. 心智模型文案重塑 | hero/§3/§4 | 工具栏/面板术语向"地图 App"对齐，提供新旧术语对照表 |
| M7（候选 1 选 1） | §10 **或** §14 **或** §11 增强 | 在 §10 决策点由用户选定 |

### 2.2 本期非目标（Phase 2+）

- §6 移动端完整适配（本期只保证不破坏桌面端，平板可看不可改）。
- §9 语音引导（turn-by-turn 步骤文案的 LLM 生成，本期 NavigationPanel 用规则化步骤即可）。
- §13 Git 分支并排 diff。
- 没被 M7 选中的另两个候选。
- Neo4j schema 变更与新写入流程。

## 3. 候选方案对比

### 3.1 三档缩放的实现路线

| 方案 | 描述 | 优点 | 缺点 | 评分 |
| --- | --- | --- | --- | --- |
| **A. 前端按需折叠**（推荐） | 前端拿全图（800 节点上限），通过 `useGraphState` 升级为 3 档过滤函数，后端不动 | 改动小、回退易；后端零变更 | 全图体量大时网络耗时高 | ★★★★☆ |
| B. 后端按 zoom 返回 | 前端传 `zoom_level=L1\|L2\|L3`，后端按层返回 | 网络小；前端逻辑薄 | 需要后端新增逻辑与缓存维度，回退复杂 | ★★★☆☆ |
| C. 三档分别接口 | `/graph/packages` + `/graph/files?pkg=` + `/graph/funcs?file=` | 缓存维度清晰 | 接口爆炸，前端切换体验差（多次往返） | ★★☆☆☆ |

**选 A**：前端折叠最小破坏，未来若性能不达标再补 B；A 不阻塞 B 的演进。

### 3.2 形状编码的实现路线

| 方案 | 描述 | 优点 | 缺点 | 评分 |
| --- | --- | --- | --- | --- |
| **A. G6 自定义 element**（推荐） | 注册 9 种自定义节点类型，分别实现 path / labels / states | 100% 可控，符合 G6 v5 推荐 | 工作量集中在 1 个文件 | ★★★★★ |
| B. 把 SVG 当 image 喂 G6 | 9 张 SVG 资源作为节点图标 | 视觉精度最高 | 不支持节点 size 与 state 动态联动 | ★★☆☆☆ |
| C. 沿用 3 形状 + 不同 stroke 标识 | 用 stroke pattern / dashed border 凑足区分度 | 改动最小 | 与原型"二维识别"目标背离 | ★☆☆☆☆ |

**选 A**：唯一与原型 §2 真正对齐的方案。

### 3.3 导航规划的实现路线

| 方案 | 描述 | 优点 | 缺点 | 评分 |
| --- | --- | --- | --- | --- |
| **A. 复用 callPath**（推荐） | 前端 NavigationPanel 调 `api.graph.analysis.callPath(from, to, maxDepth)`，渲染步骤面板 + 高亮路径 | 后端零变更，最快上线 | 仅支持 CALLS 边（无法做 CONTAINS/IMPLEMENTS 混合路径） | ★★★★☆ |
| B. 新增多源最短路接口 | `/graph/route?from=&to=&edge_types=&max_paths=` | 灵活，支持多边类型 | 需新增后端 + Cypher 调优 + 测试 | ★★★☆☆ |
| C. 多路径并排对比 | 在 A 基础上 max_paths=3 多方案 | 体验最佳 | callPath 当前是单路径，需后端改造 | ★★★☆☆ |

**选 A**：作为本期 MVP；若进度允许再扩 C，B 留到 Phase 2。

### 3.4 收藏书签的存储

| 方案 | 描述 | 优点 | 缺点 | 评分 |
| --- | --- | --- | --- | --- |
| **A. PostgreSQL 表**（推荐） | 新增 `graph_bookmarks(id, user_id, project_id, node_qname, label, tags, created_at)` | 跨设备同步；权限可控 | 需 DB migration + 后端 API | ★★★★★ |
| B. LocalStorage 本地存 | 纯前端 | 零后端工作量 | 换设备/浏览器丢失 | ★★☆☆☆ |
| C. 暂时不做持久化 | 仅会话内有效 | 0 改动 | 与 §8 验收标准冲突 | ★☆☆☆☆ |

**选 A**：必要的最小后端投入；A 后续可叠"标签搜索"等扩展。

### 3.5 M7 候选项（用户在 §10 决策点二选一）

| 候选 | 描述 | 后端工作量 | 前端工作量 | 演示价值 |
| --- | --- | --- | --- | --- |
| **M7-A §10 时间滑块** | 用 `analysis.snapshots` 拉版本列表 + 新增 `/graph/snapshot/diff` 计算两个 snapshot 差异 + 前端 TimelineSlider | 中（需补 diff 接口） | 中 | ★★★★★（最像地图 App 的"街景历史"） |
| **M7-B §14 质量叠加** | 直接用 `complexity / coupling / deadCode` 三接口数据 + 前端 QualityOverlayPanel 把节点 size 映射成复杂度、color 二阶映射成 smell 等级 | 低（无新接口） | 中 | ★★★★☆（更工程化，但视觉冲击较弱） |
| M7-C §11 死代码 / 循环依赖专项视图 | 沿用现有 `deadCode / circularDeps`，新增专项可视化 | 低 | 低 | ★★★☆☆（增量较小） |

**推荐 M7-A**：与原型 §10 立意最贴合（"地图框架没有等价物"的代码独有能力首选）。

## 4. 最终方案（待 §10 用户确认后定稿）

**默认假设**（如用户无特别意见即按此执行）：

- M1 选 A，M2 选 A，M3 选 A，M4 选 A，M7 选 A（§10 时间滑块）。
- Feature flag 开关：前端 `NEXT_PUBLIC_GRAPH_CITY_MAP_V2=1` 控制是否启用新体验，默认关闭直到 §11 验证通过。
- 旧路径保留：`/codesets/[id]/graph?legacy=1` 强制回到旧体验。

## 5. 变更点清单

### 5.1 前端

| 文件 | 变更类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | 改 | 顶层布局加 ZoomLevelSwitcher、NavigationPanel、BookmarkPanel 卡槽；feature flag 分支判断 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/ZoomLevelSwitcher.tsx` | 新增 | 三档 City/District/Building 切换器 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/NavigationPanel.tsx` | 新增 | A→B 起终点选择 + 路径步骤面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/BookmarkPanel.tsx` | 新增 | 书签列表 + 标签分组 + 跳转 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/TimelineSlider.tsx` | 新增（M7-A） | 快照时间轴 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/QualityOverlayPanel.tsx` | 新增（M7-B 备选） | 质量叠加面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphLegend.tsx` | 改 | 加入 9 种形状图例 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphContextMenu.tsx` | 改 | 加 "Star/Bookmark"、"Set as Origin/Destination" 菜单项 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` | 改 | NODE_TYPE_STYLES 扩展为 9 形状映射；保留旧值兼容 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/zoomLevels.ts` | 新增 | City/District/Building 三档过滤函数 |
| `web/app/src/components/kg-graph/GraphRenderer.tsx` | 改 | 注册 9 种自定义 G6 element；保留旧 `toG6Nodes` 路径 |
| `web/app/src/components/kg-graph/useGraphState.ts` | 改 | `showHierarchicalView` 改为接受 zoomLevel 参数 |
| `web/app/src/lib/api.ts` | 改 | 增 `graph.bookmarks` 命名空间；可能增 `graph.route` 与 `graph.snapshotDiff`（如 M7-A） |
| `web/app/src/lib/i18n.tsx` | 改 | 新文案翻译条目 |

### 5.2 后端

| 文件 | 变更类型 | 说明 |
| --- | --- | --- |
| `pkg/api/graph/handler.go` | 改 | 增 bookmark CRUD handler；增 snapshot diff handler（如 M7-A） |
| `pkg/api/graph/bookmark_handler.go` | 新增 | bookmark 路由实现 |
| `pkg/api/graph/service.go` | 改 | 增 bookmark service 方法；增 snapshot diff（如 M7-A） |
| `pkg/graph/neo4j/snapshot_diff.go` | 新增（如 M7-A） | 两 snapshot 节点/边差异 Cypher |
| `internal/db/model/bookmark.go` | 新增 | GORM model + AutoMigrate |
| `internal/db/migrations/...` | 新增 | 显式 migration（如使用文件式 migration） |
| `cmd/server/router.go`（或对应入口） | 改 | 注册 bookmark 路由 |

### 5.3 配置

- `internal/config/config.go`：新增 `Neo4jRouteMaxDepth`（默认 8）、`Neo4jSnapshotDiffMaxNodes`（默认 5000）。
- 无 docker-compose / k8s 变更。

### 5.4 数据结构

**新增 PostgreSQL 表 `graph_bookmarks`**：

```sql
CREATE TABLE graph_bookmarks (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_qname TEXT NOT NULL,
  label TEXT,
  tags JSONB DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, project_id, node_qname)
);
CREATE INDEX idx_graph_bookmarks_user_project ON graph_bookmarks (user_id, project_id);
```

**新增 API 合约**：

- `GET /api/v1/projects/{id}/graph/bookmarks` → `{ items: Bookmark[] }`
- `POST /api/v1/projects/{id}/graph/bookmarks` body `{ node_qname, label?, tags?, notes? }`
- `PATCH /api/v1/projects/{id}/graph/bookmarks/{bookmarkId}` body `{ label?, tags?, notes? }`
- `DELETE /api/v1/projects/{id}/graph/bookmarks/{bookmarkId}`
- （如 M7-A）`GET /api/v1/projects/{id}/graph/snapshots/{a}/diff/{b}` → `{ added_nodes, removed_nodes, changed_edges }`

## 6. 兼容性影响

- **现有 URL**：`/codesets/[id]/graph` 保留，URL 不变。
- **现有 API**：完全向后兼容。`/graph?max_nodes=...` 等不传新参数时行为一致。
- **现有组件**：所有现存子组件原位保留；新组件通过 feature flag 在 page.tsx 顶层并存。
- **现有 schema**：Neo4j 不变；PostgreSQL 仅新增表，不改既有表。
- **用户视觉记忆**：色板若直接切到原型蓝绿系会破坏老用户记忆 → **保留旧色为默认，把原型色作为"地图模式"专用色板**，并提供色板切换。

## 7. 回滚方案

| 层级 | 回滚步骤 | RTO（目标恢复时间） |
| --- | --- | --- |
| 前端 | 关闭 `NEXT_PUBLIC_GRAPH_CITY_MAP_V2` 环境变量并重新构建，或用户在 URL 加 `?legacy=1` | 即时（用户侧）/ 5 分钟（构建侧） |
| 后端 bookmark API | 注释 bookmark 路由注册 → 重新部署；DB 表保留（不会影响其它服务） | 10 分钟 |
| 后端 snapshot diff（如 M7-A） | 同上 | 10 分钟 |
| DB migration | 不主动回滚（仅新增表）；如必须回滚，`DROP TABLE graph_bookmarks` | 5 分钟 |
| 全量回退 | `git revert` 本任务 commit + 重新部署前后端 | 30 分钟 |

## 8. 验证方案

详见 04-verification.md，核心思路：

- 单元测试：bookmark CRUD service；zoomLevels 过滤函数；snapshot diff（如 M7-A）。
- 集成测试：bookmark API 端到端；callPath 现有测试不退化。
- 浏览器症状级验证（CLAUDE.md 调试纪律硬要求）：
  1. 三档切换在浏览器里观察节点数量与类型分布。
  2. 形状叠加灰度截图验证可识别性。
  3. NavigationPanel 选 A、B 后高亮路径出现在 G6 画布。
  4. Bookmark 加星后刷新页面仍存在。
  5. M7-A 拖时间轴节点高亮状态变化（视频证据）。
- 性能：800 节点首屏渲染时间对比 baseline。

## 9. 高风险改动附加要求（P 级强制）

### 9.1 风险评估

| 风险 | 影响域 | 严重性 | 应对 |
| --- | --- | --- | --- |
| Bookmark 表外键 ON DELETE CASCADE 误删 | 用户书签丢失 | 中 | migration 单独评审；上线前 staging 演练 |
| 新 G6 element 注册影响现有节点渲染 | 全图渲染异常 | 高 | feature flag 隔离；旧 toG6Nodes 路径保留 |
| Cypher snapshot diff 在大仓库 OOM | 服务不可用 | 中 | 限制 max_nodes；超时降级 |
| feature flag 漏配 | 用户看到半成品 | 中 | 默认 OFF + 灰度白名单 |
| 色板切换破坏现有视觉记忆 | 用户体验冲击 | 中 | 提供色板开关，文档显式说明 |
| 性能退化 | 用户感受卡顿 | 中 | baseline 量化；DevTools Performance 录屏 |

### 9.2 灰度 / 分批发布建议

1. **Phase 1.0**：仅开发环境启用 flag，内测 1 周。
2. **Phase 1.1**：staging 启用，邀请 3–5 名内部测试用户。
3. **Phase 1.2**：生产环境 OFF，提供 `?city_map=1` URL 参数允许小流量用户启用。
4. **Phase 1.3**：生产环境默认 ON，但保留 `?legacy=1` 回退入口 30 天。
5. **Phase 1.4**：30 天观察期无重大问题后，移除 legacy 入口（独立 task）。

### 9.3 监控观察点

- Prometheus 指标（后端新增）：
  - `graph_bookmark_op_total{op,status}`：bookmark CRUD 计数 + 状态
  - `graph_snapshot_diff_duration_seconds`：snapshot diff 耗时（如 M7-A）
  - `graph_route_duration_seconds`：路径查询耗时
- 前端埋点：
  - `graph.zoom.switch` 次数（按 level 分桶）
  - `graph.navigation.request` 次数 + 平均路径长度
  - `graph.bookmark.create / delete` 次数
  - `graph.timeline.drag` 次数（如 M7-A）
- 错误监控：
  - 前端 console error 中是否出现 G6 渲染异常
  - 后端 5xx 率：新端点单独看板
- 性能：
  - 首屏渲染时间 P50 / P95（前端 RUM 或 Lighthouse）

## 10. 用户决策结果（2026-05-13 确认）

| # | 决策点 | 选择 | 落地说明 |
| --- | --- | --- | --- |
| 1 | M7 选项 | **§10 时间滑块** | 后端补 `/graph/snapshots/{a}/diff/{b}`，前端 TimelineSlider |
| 2 | M4 存储 | **新增 graph_bookmarks 表** | gorm AutoMigrate + 显式 SQL migration |
| 3 | Flag 策略 | **启用 flag + `?legacy=1` 退路** | `NEXT_PUBLIC_GRAPH_CITY_MAP_V2` 默认 OFF |
| 4 | 色板 | **保留旧色默认 + 原型色作"地图模式"专用** | "地图模式"开关切换色板 + 形状（与 flag 联动） |
| 5 | 移动端硬验收 | 否（未问） | 本期保留桌面端不破坏即可，平板可看不可改 |
| 6 | ADR 立项 | 推荐立（未问） | 实施时若空间允许，落 `docs/adr/NNNN-graph-city-map-metaphor.md` |

## 11. 结论

- 设计已收敛到一个可落地的 Phase 1 范围：M1–M6 + 1 项 M7。
- 后端工作量主要在 bookmark API（必做）+ snapshot diff（如选 M7-A）。
- 前端工作量集中在 4–5 个新组件 + 1 个自定义 G6 element 文件 + 状态机参数化。
- **本文档目前为草案**；用户在 §10 决策点确认后定稿，再进入第四步代码改动。
- 若用户对方案有任何拒绝点，回到 §3 候选对比修改后再来一轮。
