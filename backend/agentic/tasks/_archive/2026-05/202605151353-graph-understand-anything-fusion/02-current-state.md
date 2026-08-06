# 02 现状分析

## 文档信息

- Task ID: 202605151353-graph-understand-anything-fusion
- 日期: 2026-05-15
- 负责人: utm

## 1. 我方图谱模块现状

### 1.1 目录结构

```
web/app/src/app/(dashboard)/codesets/[id]/graph/
├── page.tsx                          (856 行，集中编排)
├── graph.module.css                  (557 行，亮色 token + 旧布局)
├── _components/
│   ├── AnalysisResultPanel.tsx       183
│   ├── BookmarkPanel.tsx             138
│   ├── CFGModal.tsx                  297
│   ├── EdgeDetailCard.tsx             75
│   ├── GraphBreadcrumb.tsx            35
│   ├── GraphContextMenu.tsx          242
│   ├── GraphExplainPanel.tsx         151
│   ├── GraphLegend.tsx                29
│   ├── GraphStatsSidebar.tsx         381
│   ├── GraphToolbar.tsx              266
│   ├── InlineCatalogPanel.tsx        181
│   ├── NavigationPanel.tsx           218
│   ├── NodeDetailPanel.tsx           306
│   ├── TimelineSlider.tsx            203
│   ├── ZoomControl.tsx               105
│   └── ZoomLevelSwitcher.tsx          50
└── _lib/
    ├── analysisToGraph.ts            211
    ├── lodPolicy.ts                  119
    ├── types.ts                      267
    ├── worldLayout.ts                242
    └── zoomLevels.ts                  49

合计：5161 行
```

底层渲染器位于 `web/app/src/components/kg-graph/`：
- `GraphRenderer.tsx` —— G6 v5 `forwardRef`，对外暴露 `KGGraphRenderer`
- `useGraphState.ts` —— Zustand-like 自定义 state hook（节点/边/可见集/expand/undo）
- `index.ts` —— 桶导出

文件浏览器复用基础：`web/app/src/components/file-browser/`，已有 `file-tree.tsx` / `file-tree-item.tsx` / `monaco-viewer.tsx` / `file-icon.tsx`，可改造后用于本次"Files Tab"和"CodeViewer 抽屉"。

### 1.2 KGGraphRenderer 接口

```ts
export interface GraphRendererProps {
  nodes: KGNode[]
  edges: KGEdge[]
  extraG6Nodes?: any[]
  extraG6Edges?: any[]
  layout?: LayoutType | { type: string; [k: string]: unknown }
  highlightNodes?: Set<string>
  minimap?: boolean
  onNodeClick / onNodeDblClick / onEdgeClick / onNodeContextMenu / onCanvasClick / onBrushSelect
  className?: string
  autoFit?: boolean
  colorMode?: 'legacy' | 'city'          // 已存在的"代码城市地图"开关
  fixedPositions?: Map<string, {x, y}>    // 空间恒常性：禁用 G6 layout
  onViewportChange?: (info) => void       // city-map 模式回填 zoom + 视口
}

export interface GraphRendererHandle {
  focusElement, setElementState, getGraph, rerender,
  exportAsDataURL, setLayout, zoomTo
}
```

抽象边界清晰，本次扩展不需要破坏现有 props/handle，**只在内部 G6 spec 层做改造**。

### 1.3 当前页面状态机

`page.tsx` 维护的关键 useState：

```
detail / edgeDetail / activeInsight / analysisResult
explainOpen / insightsPanelOpen / catalogOpen / bookmarkPanelOpen / timelinePanelOpen
navOrigin / navDestination / navPath / pathHighlight / navPanelOpen
contextMenu / selectedNodes / cfgData / heatMode / heatMap
currentLayout / minimapEnabled / colorMode / zoomLevel / viewportInfo
```

右侧面板渲染规则（节选自 page.tsx:801-849）：

```
if (explainOpen)              → GraphExplainPanel
else if (analysisResult|...)  → AnalysisResultPanel
else if (detail | insight)    → NodeDetailPanel
else if (insightsPanelOpen)   → GraphStatsSidebar
```

EdgeDetailCard、BookmarkPanel、TimelineSlider、NavigationPanel 则以"画布内浮层"形式叠加在 `<main className="graph-container">` 内部。

**痛点**：7 个右侧面板互斥 + 4 个画布内浮层，呈现一种"按状态条件渲染什么"的发散式控制流。新方案要把它们收敛进一个 `<Sidebar>` 的 Info\|Files 双 Tab。

### 1.4 主题与 token

`globals.css` (`@tailwind base; @tailwind components; @tailwind utilities;`)：

```
:root {
  --background: 0 0% 100%;
  --foreground: 0 0% 11%;
  --primary: 47 100% 55%;          /* HuggingFace 鹅黄 */
  --card / --secondary / --muted ...
  --radius: 0.75rem;
}
```

`tailwind.config.js` 通过 `hsl(var(--xxx))` 桥接到 Tailwind 类。

`graph.module.css` 自带一套独立 token（不通过 Tailwind）：

```
--panel-bg: rgba(255, 252, 247, 0.94);
--canvas-bg: #fbf6ef;
--primary: #9d6328;
```

这是历史遗留——graph 模块层面再叠加了一层亚麻色，但与全站 HuggingFace 主题并不完全对齐。新方案有机会一次性收敛。

### 1.5 已具备能力（不能丢）

- **city-map LOD**：`_lib/lodPolicy.ts` + `_lib/worldLayout.ts` + `fixedPositions` 渲染路径
- **Snapshot Diff**：`api.graph.analysis.snapshots / snapshotDiff` + `TimelineSlider`
- **CFG**：`api.graph.cfg` + `CFGModal`（297 行复杂可视化）
- **Profile 热力图**：`api.profile.hotspots` + `heatMode/heatMap`
- **Bookmark**：CRUD + 右键菜单 `isBookmarked`
- **PathFinder**：`api.graph.analysis.callPath` + `NavigationPanel`
- **6 种 Analysis**：callers / callees / impact / implementations / interfacesOf / fieldAccess → `analysisToGraph.ts`
- **Insights Drilldown**：`api.graph.insights / drilldown` + `GraphStatsSidebar`
- **Catalog**：`InlineCatalogPanel` 内联浏览所有节点
- **右键菜单 / Brush 多选 / Undo-Redo / Export PNG-SVG**

### 1.6 i18n 与沉浸模式

- `web/app/src/lib/i18n.tsx` 提供 `useI18n()`，所有面板都已经走 `t('graph.xxx')`
- `web/app/src/components/layout/immersive-mode.tsx` 提供 `useImmersive()`，全屏切换

## 2. Understand-Anything 原型现状

### 2.1 技术栈

- React 19 + Vite + TypeScript（strict）+ ESM
- @xyflow/react（React Flow v12）作图渲染
- Zustand 5 作状态
- TailwindCSS v4（用 `@theme { ... }` 在 CSS 内声明 token，**v3 不支持**）
- ELK / Dagre / d3-force / Graphology（多布局可选）
- prism-react-renderer 作 Code Viewer
- react-markdown / hast-util-to-jsx-runtime
- Vitest

### 2.2 目录结构（dashboard 包）

```
understand-anything-plugin/packages/dashboard/src/
├── App.tsx                         (核心编排，~600 行)
├── store.ts                        (Zustand)
├── index.css                       (@theme block + glass / noise / animations)
├── main.tsx
├── contexts/I18nContext.tsx
├── hooks/{useIsMobile,useKeyboardShortcuts}.ts
├── themes/{index.ts,presets.ts,theme-engine.ts,ThemeContext.tsx,types.ts}
├── locales/{en,zh,zh-TW,ja,ko}.ts
├── utils/{containers,edgeAggregation,elk-layout,filters,layerStats,layout,layout.worker,louvain}.ts
└── components/
    ├── GraphView.tsx                   React Flow 主视图
    ├── DomainGraphView.tsx
    ├── KnowledgeGraphView.tsx
    ├── CustomNode.tsx                  节点 = React JSX，glass + 衬线 + 徽章
    ├── ContainerNode.tsx / DomainClusterNode.tsx / FlowNode.tsx
    ├── LayerClusterNode.tsx / PortalNode.tsx / StepNode.tsx
    ├── NodeInfo.tsx                    右侧 Info Tab 内容
    ├── FileExplorer.tsx                右侧 Files Tab 内容（由 graph 派生）
    ├── CodeViewer.tsx                  底部抽屉 + 全屏 Modal
    ├── SearchBar.tsx / FilterPanel.tsx / ExportMenu.tsx / LayerLegend.tsx
    ├── DiffToggle.tsx / PathFinderModal.tsx / KeyboardShortcutsHelp.tsx
    ├── PersonaSelector.tsx / LearnPanel.tsx / ProjectOverview.tsx
    ├── ThemePicker.tsx / TokenGate.tsx / WarningBanner.tsx
    ├── Breadcrumb.tsx / NodeTooltip.tsx
    └── Mobile{Layout,BottomNav,Drawer}.tsx
```

### 2.3 视觉 token（来自 index.css）

```
深色根：       #0a0a0a   surface #111  elevated #1a1a1a  panel #141414
金棕强调：     accent #d4a574  dim #c9a96e  bright #e8c49a
文本：         primary #f5f0eb  secondary #a39787  muted #6b5f53
边框：         rgba(212,165,116, 0.12 / 0.25)

节点（13 种结构）：file/function/class/module/concept/config/document/service/table/endpoint/pipeline/schema/resource
节点（5 种知识）：article/entity/topic/claim/source

玻璃面板：     rgba(20,20,20, 0.8 / 0.95) + backdrop-blur(12/16px)
光晕：         rgba(212,165,116, 0.15 / 0.4 / 0.6)
噪点：         SVG fractalNoise opacity 0.03 全屏 fixed overlay

字体：         DM Serif Display (heading) / Inter (body) / JetBrains Mono (code)
```

### 2.4 布局结构

```
┌──────────────────────────────────────────────────────────────┐
│ TopBar：Logo · SearchBar · PersonaSelector · ThemePicker · …  │ 48px
├───────────────────────────────────────────────┬──────────────┤
│                                                │  Sidebar     │
│       Graph Canvas (React Flow)                │  360px       │
│                                                │              │
│       LayerLegend (左下浮层)                    │  [Info|Files]│
│       Controls (右下浮层 zoom/fit)              │              │
│                                                │  Info:       │
│                                                │   - default  │
│                                                │     ProjectOv│
│                                                │   - selected │
│                                                │     NodeInfo │
│                                                │   - learn    │
│                                                │     LearnPan │
│                                                │              │
│                                                │  Files:      │
│                                                │     FileExpl │
├────────────────────────────────────────────────┴──────────────┤
│ CodeViewer 抽屉（隐藏 / 滑出 / Expand 全屏 Modal）              │ 0 / 40% / full
└──────────────────────────────────────────────────────────────┘
```

### 2.5 键盘快捷键体系（节选自 App.tsx:255-367）

```
Shift+?  打开 / 关闭快捷键帮助
Esc      逐层关闭（PathFinder → Filter → Export → CodeViewer expand → CodeViewer → 取消选中 → 退出 layer 详情 → 停止 Tour → 关闭 Help）
/        聚焦 SearchBar
ArrowL/R Tour 上一步 / 下一步
d        diff 模式
f        Filter Panel
e        Export Menu
p        PathFinder Modal
```

### 2.6 节点 JSX 样例（CustomNode.tsx 节选）

```tsx
<Handle type="target" position={Position.Top} className="!opacity-0" />
<div
  className={`
    px-3 py-2 rounded-lg backdrop-blur-md
    ${selected ? 'shadow-[0_0_20px_var(--glow-accent)]' : ''}
    ${diffChanged ? 'diff-changed-glow' : ''}
  `}
  style={{ borderLeft: `3px solid ${typeColors[node.type]}` }}
>
  <div className="font-heading text-sm">{node.label}</div>
  <div className="text-xs text-text-muted font-mono">{node.filePath}</div>
  <span className={`text-[10px] uppercase tracking-wider ${typeTextColors[node.type]}`}>
    {node.type}
  </span>
</div>
<Handle type="source" position={Position.Bottom} className="!opacity-0" />
```

—— 这是 **CSS-on-DOM** 才能做到的：`backdrop-blur-md`、衬线字 `font-heading`、内联 `<span>` 徽章、`shadow-[0_0_20px_var(--glow-accent)]` 自然过渡。

## 3. 两边差异矩阵

| 维度 | 我方现状 | 原型 | 是否影响融合 |
| --- | --- | --- | --- |
| 渲染引擎 | AntV G6 v5（Canvas） | React Flow v12（DOM）| **是**，详情档需引入 G6 HTML 节点 |
| React | 18 | 19 | 不迁移 |
| Tailwind | v3 + HSL CSS vars | v4 `@theme` block | 不迁移，按 v3 写法对齐 token |
| 主题 | HuggingFace 亮色（鹅黄）| Dark Luxury（黑金）| **是**，新增 `[data-theme="dark-luxury"]` 作用域 |
| 字体 | Inter + Maple Mono | DM Serif Display + Inter + JetBrains Mono | **是**，新增衬线大字 |
| 节点视觉 | SVG 矩形 + 文本 | 玻璃 + 渐变 + 光晕 + 衬线 | **是**，需扩展 G6 节点 spec |
| 侧栏 | 7 面板互斥 + 4 浮层 | Info\|Files 双 Tab（360px）| **是**，重构 page.tsx |
| 代码查看器 | Monaco 编辑器（独立路由）| 底部抽屉滑出 + Expand 全屏 | **是**，改造 monaco-viewer 包成 drawer |
| 文件树 | `file-browser/file-tree.tsx`（接 codeset API） | 由图节点 `filePath` 派生 | **是**，写一个轻量 builder |
| 键盘快捷键 | 仅 Esc 在 immersive 生效 | 全套体系 + Help Modal | **是**，新增 hook + UI |
| i18n | `useI18n()` zh/en | zh/en/ja/ko/zh-TW | 沿用我方，本次不扩 ja/ko |
| city-map LOD | 已具备 | 无（用 ELK + filters）| **保留**，原型这条线不带 |
| Snapshot Diff | 已具备 | 仅静态 diff overlay | **保留** |
| CFG / 热力图 / Bookmark / PathFinder / Insights / Catalog | 全部具备 | 无（PathFinder 例外）| **保留**，整合入新 Sidebar |
| Tour / Persona / Domain View / Knowledge View | 无 | 有 | **本次不做**，列入后续阶段 |
| 移动端 | 无 | 有 MobileLayout | **本次不做** |

## 4. 可复用 vs 必须重写

### 4.1 可直接复用

- `KGGraphRenderer` 外部接口（不破坏）
- `useGraphState` 状态层
- `lodPolicy.ts / worldLayout.ts / zoomLevels.ts`
- `analysisToGraph.ts`（6 种 analysis 转换）
- `useI18n()` / `useImmersive()`
- `components/file-browser/file-tree.tsx` 的视觉（接入新数据源）
- `components/file-browser/monaco-viewer.tsx`（包成 drawer）
- 现有 Tailwind v3 + HSL CSS vars 体系（叠一层新主题作用域）

### 4.2 需要扩展或部分改造

- `KGGraphRenderer` 内部 G6 spec：颜色 token 由 HSL → 13/5 语义节点色；选中态光晕；增加 dim-fade 状态；增加 HTML 节点详情档
- `page.tsx` 编排逻辑：把 7 面板互斥规则收敛进 `<Sidebar tab="info"|"files">`
- `globals.css`：新增 `[data-theme="dark-luxury"]` 作用域 + glass / noise / kbd / animations utility
- `tailwind.config.js`：新增 `--color-node-*` 与 `--color-accent*` 颜色 token

### 4.3 需要新写

- `_components/sidebar/Sidebar.tsx`（含 Tab 切换）
- `_components/sidebar/Info/ProjectOverview.tsx`
- `_components/sidebar/Info/NodeInfo.tsx`（替代当前 NodeDetailPanel，但保留"深入分析"折叠区接 CFG / Insights / Analysis）
- `_components/sidebar/Files/FileTree.tsx`（由 graph 派生）
- `_components/CodeViewerDrawer.tsx`（封装 monaco-viewer 成底部抽屉 + 全屏 Modal）
- `_components/KeyboardShortcutsHelp.tsx`
- `_hooks/useKeyboardShortcuts.ts`
- `_lib/buildFileTree.ts`（参考原型 FileExplorer.tsx:24-90）
- `_components/ThemePicker.tsx`（黑金 / 亮色 / 跟随系统三选一，作用域为图谱模块）

### 4.4 需要废弃 / 合并

- 当前 `NodeDetailPanel.tsx`（306 行）→ 拆为 `NodeInfo.tsx` + 内嵌的 Analysis / CFG / Insights 触发器
- 当前 `GraphStatsSidebar.tsx`（381 行）→ Insights 部分迁入 ProjectOverview 折叠区
- 当前 `EdgeDetailCard.tsx`（75 行）→ 作为 Info Tab 的"边详情"子视图，复用相同的卡片样式
- 当前 `GraphExplainPanel.tsx`（151 行）→ 作为 NodeInfo 内的"AI 解释"折叠区
- 当前 `AnalysisResultPanel.tsx`（183 行）→ 作为 Info Tab 内的"分析结果"子视图
- 当前 `BookmarkPanel.tsx` / `NavigationPanel.tsx` / `TimelineSlider.tsx` 三者继续作为画布内浮层（不进 Sidebar），但视觉重做为黑金玻璃风格
- 当前 `graph.module.css`（557 行亚麻色 token）→ 大部分删除，保留少量结构样式

## 5. 上下游影响评估

- 上游：图数据 API（`api.graph.*`、`api.profile.*`）零影响
- 横切：i18n、ImmersiveMode、TopNav、layout/dashboard 共享布局零影响
- 下游：codeset 详情其他 Tab（files / analysis / catalog / explorer / studio / qa / query / insights）零影响——本次改造严格限制在 `/codesets/[id]/graph/` 路由树内 + 渲染器内部

## 6. 结论

- 现状盘点已完整，渲染器抽象层干净，旁路功能可以分阶段收敛进新侧栏
- 没有需要先行处理的技术债（除了 `graph.module.css` 那套老亚麻 token 与全站主题不一致——本次顺便整理）
- 可以进入方案设计
