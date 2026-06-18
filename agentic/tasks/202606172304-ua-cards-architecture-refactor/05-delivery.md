# 05 交付总结与闭环

## 文档信息

- Task ID: 202606172304-ua-cards-architecture-refactor
- 需求标题: Cards 视图全量接入 Understand Anything 的架构重整
- 日期: 2026-06-17
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 建立 Cards 视图全量接入 Understand Anything 的功能对照矩阵：`06-ua-parity-matrix.md`。
- 将 `CardsGraphView.tsx` 从单体实现拆成多个深模块：
  - `lib/cardsVisibleGraph.ts`: 可见图派生、过滤、搜索、边投影、路径查找。
  - `lib/cardsNodeLocalization.ts`: 节点展示数据本地化。
  - `lib/cardsViewTypes.ts`: Cards UI 共享类型。
  - `lib/cardsViewUtils.ts`: 共享工具函数。
  - `components/CardsInfoPanels.tsx`: ProjectOverview / NodeInfo / FileExplorer 方向的侧栏模块。
  - `components/CardsSearchBar.tsx`: 搜索 UI。
  - `components/CardsFilterPanel.tsx`: 筛选面板。
  - `components/CardsPathFinderModal.tsx`: 路径查找弹窗。
  - `components/CardsCodeViewer.tsx`: 源码查看器。
- 保持 `/codesets/[id]/graph?view=cards` 的现有行为，不改后端接口、不改默认 map 视图。

### 2. 为什么这么改

用户要求按架构层面完整接入 UA，而不是在一个文件里继续堆功能。UA 源码的核心形态是 Dashboard shell + store + GraphView + Search/Filter/Export/Theme/Path/Code/Info 等独立能力模块；本切片先把本项目 Cards 的真实功能切成可维护的 interface，后续才能干净接入 Theme、Keyboard、Export、Diff、Learn、Mobile 和 Relationship Info Panel。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 重构 | 从 2125 行降到 714 行，保留编排、画布、状态派生 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsInfoPanels.tsx` | 新增 | 侧栏信息面板、项目概览、文件列表模块 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSearchBar.tsx` | 新增 | 搜索输入和结果下拉 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsFilterPanel.tsx` | 新增 | 筛选面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsPathFinderModal.tsx` | 新增 | 路径查找弹窗 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsCodeViewer.tsx` | 新增 | 源码查看器 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph.ts` | 新增 | 可见图和交互派生逻辑 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNodeLocalization.ts` | 新增 | 节点本地化展示逻辑 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes.ts` | 新增 | 共享类型与尺寸常量 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewUtils.ts` | 新增 | 共享工具函数 |
| `agentic/tasks/202606172304-ua-cards-architecture-refactor/*` | 新增/更新 | 需求、现状、设计、验证、交付、命令记录、UA 对照矩阵 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。

#### 4.2 接口变更

- 是否有: 无后端接口变更；前端内部新增模块 interface。

#### 4.3 数据变更

- 是否有: 无。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

需要。

#### 5.2 回滚方式

回滚本任务提交并重新部署 frontend。

### 6. 已知限制

- 本切片是架构地基，不表示 UA 全量功能已经完成。
- `SearchMode=semantic` 当前仍是 UI 状态，尚未接语义搜索 adapter。
- `PathFinder` 当前仍基于可见边最短路，后续需接 RelationshipPath/RoadSegment。
- `ThemePicker`、完整 Export、Diff、Keyboard Help、LearnPanel、MobileLayout 尚未接入。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 架构层面干净接入 UA 的地基 | 已完成本切片 | 已拆出核心 feature 模块和纯逻辑模块 |
| UA 全量功能对照 | 已完成 | `06-ua-parity-matrix.md` 已列出源码模块、当前状态、下一步 |
| 不堆砌、不缝补 | 已完成本切片 | 主文件大幅瘦身，模块 interface 明确 |
| 保持现有功能不回退 | 代码级验证通过 | 单测和完整构建通过；浏览器冒烟待部署后补 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1: Cards 架构不再继续单文件堆叠 | 满足 | `CardsGraphView.tsx` 2125 行 → 714 行 |
| AC-2: UA 功能接入有明确矩阵 | 满足 | `06-ua-parity-matrix.md` |
| AC-3: 代码级验证通过 | 满足 | `npm run test -- ua-cards-model geojson-api`、`NEXT_TELEMETRY_DISABLED=1 npm run build` |
| AC-4: 3000 症状级验证 | 满足 | Puppeteer 真实浏览器冒烟，Cards 与 Map 切换 console error 均为 0 |

### 9. 验证证据汇总

- Vitest: 2 个测试文件通过。
- Next build: 生产构建通过。
- 构建过程仅有既有 lint warning，没有本任务新增阻断错误。
- Docker frontend 镜像构建通过，并已部署到 3000。
- 浏览器 Cards 冒烟：React Flow 节点/边存在，搜索/筛选/路径弹窗存在，console error 0。
- 浏览器切换冒烟：从 Cards 点击“地图”回到 MapLibre 视图，console error 0。

### 10. 遗留问题

- 后续要接 UA 全量功能，推荐按 `06-ua-parity-matrix.md` 的顺序继续：
  1. `CardsDashboardShell` / 状态真源。
  2. Theme / Keyboard / Export / Diff。
  3. Relationship Info Panel 与 RelationshipPath/RoadSegment。
  4. Learn / Persona / Mobile。

### 11. 上线建议 / 是否可发布

可发布；已部署到 3000 并完成真实浏览器冒烟。

### 12. 后续待办

- 抽 `CardsDashboardShell` 与状态真源。
- 接 ThemePicker 与 theme engine。
- 将 Path Finder 切到 RelationshipPath/RoadSegment 事实源。
- 补完整 ExportMenu 与 KeyboardShortcutsHelp。

### 13. 最终结论

本切片完成 Cards 视图接入 UA 全量功能前的架构地基，保持现有功能路径不变，并通过代码级验证、部署验证和真实浏览器症状级验证，可闭环。
