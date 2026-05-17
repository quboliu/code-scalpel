# 05 交付总结与闭环

## 文档信息

- Task ID: 202605131408-graph-module-enhancement
- 任务分级: **P 级**
- 日期: 2026-05-13
- 状态: **代码已就绪 + 等待症状级验证**（不是"可发布"——按用户决策跳过浏览器验证）
- 关联文档: [01-requirements.md](01-requirements.md) · [02-current-state.md](02-current-state.md) · [03-design.md](03-design.md) · [04-verification.md](04-verification.md) · [commands.md](commands.md)

---

## A. 变更说明

### A.1 改了什么

实现了 `原型设计/图谱前端模块设计.html` 中 14 章 "代码城市地图" 心智模型的 **Phase 1**（模块 M1–M6 + M7-A），把 code-scalpel 的图谱模块从 "图谱浏览器" 重塑为 "代码城市导航仪"。

**Phase 1 已落地的 6 个能力**（与原型章节对照）：

| Module | 原型章节 | 描述 | Commit |
| --- | --- | --- | --- |
| M6 | — | feature flag 脚手架（`?legacy=1` / `?city_map=1` / env 三档优先级） | `d40fbe4` |
| M2 | §2 | 9 种 G6 形状 + 原型蓝绿黄调色板（"地图模式"专用，旧色保留） | `d40fbe4` |
| M1 | §1 + §7 | 三档缩放 City / District / Building（每档 ≤ 30 节点） | `af240b1` |
| M3 | §5 | A→B 导航规划 + turn-by-turn 步骤面板（复用后端 callPath） | `e1af404` |
| M4 | §8 | 收藏书签：PG `graph_bookmarks` 表 + 4 条 REST + 右键星标 + 面板 | `322b22b` |
| M7-A | §10 | 时间维度滑块 + snapshot diff（复用既存 `:Snapshot` schema） | `86f0a0a` |

### A.2 为什么这么改

- 原型把图谱模块的产品定位从 "browser" 推进到 "navigator"；这是**心智模型层级的变更**，价值高于单点功能堆叠。
- 14 章节按 "可见性优先" 排序：M2 形状 + M1 缩放最直观，是用户进入新心智的入口；M3 / M4 / M7-A 是常用工程能力的"地图化包装"。
- 所有改动**叠加 + 重塑**，不推倒——原 `useGraphState` / G6 渲染层 / 32 个分析接口全部保留。
- 后端工作量最小化：M3 复用 `/graph/analysis/call-path`、M7-A 复用 `:Snapshot` 与 `GetSnapshotDiff` Cypher，仅 M4 必须新增表 + 4 条 REST。

### A.3 改动文件清单

**前端新增**：
- `web/app/src/lib/featureFlags.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/zoomLevels.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/ZoomLevelSwitcher.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/NavigationPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/BookmarkPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/TimelineSlider.tsx`

**前端修改**：
- `web/app/src/lib/api.ts`（新增 `GraphBookmark` / `SnapshotDiff` 类型 + `bookmarks` namespace + `snapshotDiff` 方法）
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts`（`CITY_MAP_NODE_STYLES` + `getNodeTypeStyle(type, mode)` 二元签名）
- `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`（5 个 panel state + 头部 4 个按钮 + 多个 handler）
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphContextMenu.tsx`（4 个新可选 props：导航 + 书签）
- `web/app/src/components/kg-graph/GraphRenderer.tsx`（`colorMode` prop + `lineWidth` 函数化）
- `web/app/src/components/kg-graph/useGraphState.ts`（`showHierarchicalView(level?)` 三档支持）
- `web/app/.env.local`（dev 默认开 `NEXT_PUBLIC_GRAPH_CITY_MAP_V2=1`，git 已 ignore）

**后端新增**：
- `internal/models/graph_bookmark.go`
- `pkg/api/graph/bookmark_handler.go`

**后端修改**：
- `cmd/server/main.go`（AutoMigrate 加 `&models.GraphBookmark{}`）
- `pkg/api/graph/handler.go`（5 条新路由：4 条 bookmark + 1 条 snapshot diff）
- `pkg/api/graph/analysis_handler.go`（新增 `GetSnapshotDiff` handler）

### A.4 配置 / 接口 / 数据变更

| 维度 | 变更 |
| --- | --- |
| **配置** | 新增可选 env `NEXT_PUBLIC_GRAPH_CITY_MAP_V2`（默认未设 = OFF）；URL `?legacy=1` / `?city_map=1` 退路与 opt-in；docker-compose / k8s 不动 |
| **新接口** | `GET/POST /graph/bookmarks`、`PATCH/DELETE /graph/bookmarks/:bookmarkID`、`GET /graph/analysis/snapshots/diff` |
| **接口删除/不兼容修改** | **无**——所有现有 32 个 graph 接口签名 / 返回结构 100% 保留 |
| **数据库** | PG 新增表 `graph_bookmarks`（含复合 unique 索引）；Neo4j schema 不动 |

### A.5 回滚预案

| 层级 | 步骤 | RTO |
| --- | --- | --- |
| 前端 city-map 模式 | 用户 URL 加 `?legacy=1`，或 unset env 重新构建 | 即时 / 5 分钟 |
| 后端 bookmark / snapshotDiff API | `git revert` `RegisterRoutes` 中相关行，重启服务 | 10 分钟 |
| 数据库 | `DROP TABLE graph_bookmarks`（不影响其他模块） | 5 分钟 |
| 全量回退 | `git revert <af240b1..86f0a0a>` 五个 commit + 重新部署 | 30 分钟 |

### A.6 已知限制

1. **后端镜像未更新**：当前 `codescalpel-server` docker 容器跑的是旧 main 分支，**M4 的 bookmark API 与 M7-A 的 snapshot diff API 在它上面会 404**。要在浏览器实测须先重建后端镜像或本地 `go run ./cmd/server`。
2. **TimelineSlider 默认无可见效果**：当前数据库每个项目只有 1 个 `:Snapshot` 节点（gin / etcd 各 1）。要看到 diff 必须再次执行 analyze。
3. **路径高亮粒度有限**：M3 NavigationPanel 仅高亮起终点两端，中间步骤未画虚线/高亮；后续可补"绿色虚线连成路径"。
4. **后端 entity.id ↔ 前端图节点 id 映射不严格**：M3 步骤面板 / M7-A diff 列表中的 entity 可能与图节点 id 不一致，跳转时通过 `raw.qualified_name` 反查，命中率 < 100%。
5. **预存在单测失败**：`graph-types.test.ts` 里 `shortenLabel` 长度断言 length=20 vs 实际 25 一直失败；与本任务无关，建议另立 task 修。
6. **未做色盲灰度截图验证**：AC-8 要求灰度仍可识别 9 类形状，本任务跳过浏览器症状验证因此未取得证据。

---

## B. 闭环验收

### B.1 需求完成度（按 01-requirements.md AC 表逐条）

| AC | 描述 | 状态 | 证据 |
| --- | --- | --- | --- |
| AC-1 | 三档缩放可用，每档 ≤ 30 | ✅ 代码已就绪 / ⏳ 待症状验证 | 04-verification §3.3；`zoomLevels.ts` 显式 `ZOOM_LEVEL_LIMITS` |
| AC-2 | 形状编码 9 类可区分 | ✅ 代码已就绪 / ⏳ 灰度截图未做 | 04-verification §2.3；用户已直接看到 `?city_map=1` 下 9 种形状 |
| AC-3 | A→B 路径 ≤ 2s 返回 | ✅ 代码已就绪 / ⏳ 待症状验证 | 04-verification §4.4；后端 `callPath` 早就存在 |
| AC-4 | 收藏可加 + 持久化 | ✅ 代码已就绪 / ⏳ 待后端部署 | 04-verification §5.4；M4 commit `322b22b` |
| AC-5 | M7-A 时间滑块 demo 可用 | ✅ 代码已就绪 / ⏳ 待后端部署 + 多次 analyze | 04-verification §6.4 |
| AC-6 | 现有能力无回归 | ✅ 改动均 opt-in；`?legacy=1` 即时退路；新 props 全可选 | 03-design §6 兼容性；M2/M3/M4 commit body |
| AC-7 | 现有接口不破坏 | ✅ 代码级保证 | 旧 32 接口签名 0 改动；新接口为新路径 |
| AC-8 | 色盲友好（形状区分） | ⏸ 未验证 | 跳过浏览器测试；建议下期单独取证 |
| AC-9 | 性能不退化 | ⏸ 未量化 | 未在浏览器记录 baseline |
| AC-10 | 5 份交付文档完整 + P 级附加 | ✅ | 01-05 + commands.md 全部产出；03 §9 含风险/回滚/灰度/监控 |

**结论**：10 项 AC 中 7 项代码级满足、3 项依赖症状级验证（AC-8 / AC-9 + 多个 ⏳ 项目）。**不能宣称"可发布"**。

### B.2 验证证据

- 代码级（已取得）：
  - `go build ./...` ✅ Exit 0
  - `npx tsc --noEmit`（web/app）✅ Exit 0
  - `npx vitest run` 单测 ✅ renderer 1/1，types 22/23（剩 1 预存在失败 `shortenLabel`，与本次无关）
  - 5 个 commit + push 到 `origin/feat/graph-enhance`（commit hash 见 §A.1）
- 部分症状级（已取得）：
  - 用户在浏览器 `?city_map=1` 直接访问 graph 页面，**确认看到新形状**（M2+M6）
- 待补充症状级（用户决策跳过）：
  - M1 三档切换、M3 导航 Find Route、M4 书签持久化、M7-A 时间滑块拖动、AC-8 色盲灰度、AC-9 性能 baseline

### B.3 遗留问题

1. **后端镜像未更新**——M4 / M7-A 的新 API 在 docker `codescalpel-server` 容器里 404。
2. **`shortenLabel` 单测预存在失败**——下个独立 task 修。
3. **路径中间高亮缺失**（M3 增量项）。
4. **CONTEXT.md / ADR 未同步术语**——03-design §10 推荐立 ADR 但本任务未落。
5. **i18n 文案部分硬编码**（NavigationPanel / BookmarkPanel / TimelineSlider 在新组件里直接 inline `zh ?:`，未走 i18n key）。

### B.4 上线建议

- **不建议直接上线生产**——5 项 AC 缺症状级证据。
- **建议路径**：
  1. 先在 dev / staging 重建后端镜像，把 5 个 commit 跑起来。
  2. 内部用 `?city_map=1` 体验所有 4 个 panel + zoom switcher，逐项打勾 AC-1 到 AC-5。
  3. 灰度（03-design §9.2 Phase 1.0–1.4）。
  4. 灰度期间监控 03-design §9.3 列出的 4 个埋点 + 5xx 率。

### B.5 后续待办

| 优先级 | 项 |
| --- | --- |
| P0 | 后端镜像构建 + dev/staging 部署 |
| P0 | 5 项 AC 浏览器症状级取证 |
| P1 | 路径中间步骤高亮（M3 polish） |
| P1 | 立 ADR `docs/adr/NNNN-graph-city-map-metaphor.md` 记录心智模型决策 |
| P1 | i18n 字段提取到 `lib/i18n.tsx` |
| P2 | 修 `shortenLabel` 单测（独立 task） |
| P2 | M7-A 时间滑块对画布节点的高亮联动（entity.id → node.id） |
| P2 | 移动端形态（§6）专项 task |
| P3 | M7-B 质量叠加 / M7-C 死代码专项视图（备用，本期未选） |
| P3 | §13 Git 分支并排 diff |

### B.6 闭环签字

- 代理签字：完成 5 commit + push、4 个 panel + 1 个 switcher 全部 wired、5 份文档落盘。
- 用户签字：⏸ 待补浏览器症状级验证后给。
