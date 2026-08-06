# 02 现状分析

## 文档信息

- Task ID: 202605152221-graph-react-flow-migration
- 日期: 2026-05-15
- 负责人: utm

## 1. 上次任务遗产盘点

[202605151353-graph-understand-anything-fusion](../202605151353-graph-understand-anything-fusion/05-delivery.md) 已交付的 chrome（**全部保留**）：

| 阶段 | 交付物 | 与本次关系 |
| --- | --- | --- |
| P1 | dark-luxury 主题 token + ThemePicker + DM Serif Display | ✅ 保留，新画布直接用 `bg-card`、`font-serif`、`var(--color-node-*)` |
| P2 | Sidebar (Info\|Files) + ProjectOverview / NodeInfo / EdgeInfo / FileTree | ✅ 保留，新画布的点选事件接到现有 setDetail / setEdgeDetail 即可 |
| P3 | CodeViewerDrawer + useKeyboardShortcuts + KeyboardShortcutsHelp | ✅ 保留，键盘快捷键中部分（如 Esc 分层关闭）需新增对 React Flow viewport 的清理 |
| P4 | G6 canvas 节点 spec 主题感知 | ❌ **已 revert**（commit cf97678），新画布用不到 |
| P5 | 衬线 H1 + 浮层重做 | ✅ 保留 |

## 2. 原型 dashboard 关键文件 / 算法

### 2.1 节点组件（7 个 React 组件，约 480 行）

```
原型/.../packages/dashboard/src/components/
├── CustomNode.tsx          (节点本体 = 信息卡片，约 200 行)
├── ContainerNode.tsx       (容器节点，约 100 行，半透明大盒子)
├── LayerClusterNode.tsx    (架构 Layer 集群，约 104 行)
├── PortalNode.tsx          (跨层入口，约 64 行)
├── FlowNode.tsx            (Domain flow，约 52 行)
├── StepNode.tsx            (Domain step，约 53 行)
└── DomainClusterNode.tsx   (Domain 集群，约 66 行)
```

`CustomNode.tsx` 的关键 JSX（已确认可直接搬过来用我们 P1 的 token）：

```tsx
<div className="relative rounded-lg bg-elevated border border-border-subtle ... min-w-[180px] max-w-[220px]">
  <div className="absolute left-0 top-0 bottom-0 w-1" style={{ backgroundColor: barColor }} />
  <Handle type="target" position={Position.Top} />
  <div className="pl-4 pr-3 py-2">
    <div className="flex items-center justify-between mb-1">
      <span className="text-[10px] font-semibold uppercase">{data.nodeType}</span>
      <span className="text-[9px] font-mono">{data.complexity}</span>
    </div>
    <div className="text-sm font-heading text-text-primary truncate">{truncatedName}</div>
    <div className="text-[11px] text-text-secondary mt-1 line-clamp-2">{data.summary}</div>
  </div>
  <Handle type="source" position={Position.Bottom} />
</div>
```

**移植映射**（原型 token → 我们 P1 token）：
- `bg-elevated` → `bg-card`（HSL var 自动适配）
- `border-border-subtle` → `border-border/40`
- `text-text-primary` → `text-foreground`
- `text-text-secondary` → `text-muted-foreground`
- `font-heading` → `font-serif`（我们 P1 已加 serif fontFamily）

### 2.2 算法 utils（5 个文件，约 760 行）

```
原型/.../utils/
├── containers.ts           (156 行) 按文件夹路径 + Louvain 社区聚合
├── elk-layout.ts           (244 行) ELK 适配器 + 容错修复
├── layout.ts               (266 行) ELK options + nodesToElkInput + mergeElkPositions
├── layout.worker.ts        (47 行)  ELK 跑在 Web Worker 上
├── louvain.ts              (47 行)  Louvain 社区检测
└── edgeAggregation.ts      跨层边聚合
```

### 2.3 Layer detector（启发式）

`原型/.../packages/core/src/analyzer/layer-detector.ts`（284 行）：按文件夹路径关键字识别 5+ 种 Layer：

```ts
const LAYER_PATTERNS = [
  { patterns: ["routes", "controller", "handler", "endpoint", "api"], layerName: "API Layer" },
  { patterns: ["service", "usecase", "use-case", "business"],          layerName: "Service Layer" },
  { patterns: ["model", "entity", "schema", "database", "db", ...],    layerName: "Data Layer" },
  { patterns: ["component", "view", "page", "screen", "layout", ...],  layerName: "UI Layer" },
  { patterns: ["middleware", "interceptor", "guard", ...],             layerName: "Middleware Layer" },
  ...
]
```

**适配我们 Go codebase**：原型这套关键字也适用于 Go（`pkg/handler`、`pkg/service`、`pkg/model` 等约定）。Day 5 接业务数据时如果识别率差，再扩 Go 特有 patterns（`cmd/`、`internal/`、`pkg/` 三层）。

## 3. 我方现有渲染层（保留作为 `?engine=g6` 兜底）

```
web/app/src/components/kg-graph/
├── GraphRenderer.tsx       (488 行) G6 v5 forwardRef + 完整 handle，已 revert 到 P3 状态
├── useGraphState.ts        Zustand-like state hook
└── index.ts                桶导出
```

新画布 `_components/v2/GraphView.tsx` 完全独立，不复用 KGGraphRenderer 的 API surface，而是直接基于 `@xyflow/react` 重新做。

## 4. 数据规模实测

| 项目 | 节点 | 边 | 当前 G6 表现 |
| --- | --- | --- | --- |
| go-etcd-v3.5.16 | 371 | 454 | 流畅 |
| gin-v1.10.0 | 384 | 721 | 流畅 |
| 原型 fixture | 3000 | 5100 | React Flow + container 折叠 ≥30fps |

**结论**：当前数据完全在 React Flow 舒适区内（≤1000 节点）。3000 节点 fixture 是性能 sanity，超过这个规模需要 Phase B（不做）。

## 5. 双引擎并存策略

`page.tsx` 顶层增加 `engine` state：

```ts
function resolveEngine(): 'rf' | 'g6' {
  const params = new URLSearchParams(window.location.search)
  if (params.get('engine') === 'g6') return 'g6'
  if (params.get('engine') === 'rf') return 'rf'
  return 'rf'  // 默认 React Flow
}
```

渲染：

```tsx
{engine === 'rf' ? <V2GraphView ... /> : <KGGraphRenderer ... />}
```

两个引擎共用：
- 顶层 state（selectedNodeId / detail / edgeDetail / sidebarTab / theme / codeViewerPath / ...）
- Sidebar（NodeInfo / EdgeInfo / ProjectOverview / FileTree）
- CodeViewerDrawer
- KeyboardShortcutsHelp + 快捷键
- GraphModuleNav

两个引擎独占：
- KGGraphRenderer 独占：city-map LOD（fixedPositions）、Snapshot Diff 浮层、CFG Modal 触发、热力图、Bookmark 浮层、Insights 面板、6 种 Analysis 浮层
- V2GraphView 独占：Layer Tabs、Container 折叠、ELK 布局、Detail Level 切换、Persona 过滤

## 6. 复用清单

### 6.1 可直接抄

- 原型 `CustomNode.tsx` / `ContainerNode.tsx` / `LayerClusterNode.tsx` / `PortalNode.tsx` / `FlowNode.tsx` / `StepNode.tsx` / `DomainClusterNode.tsx`：抄过来改 className 即可
- 原型 `utils/elk-layout.ts` + `utils/layout.ts`：直接拷贝
- 原型 `utils/containers.ts` + `utils/louvain.ts`：直接拷贝
- 原型 `core/src/analyzer/layer-detector.ts` 的 `LAYER_PATTERNS`：拷贝到 `_lib/v2/layerDetector.ts`

### 6.2 需要适配

- 原型 `store.ts` 用 Zustand，我们当前 page.tsx 用 useState；只移植 `expandedContainers / activeLayerId / detailLevel / persona / nodeTypeFilters` 这五个 state 到 page.tsx 顶层
- 原型 `GraphView.tsx`（约 750 行）按业务逻辑改写为我们的 `V2GraphView.tsx`，复用其结构骨架
- 原型 `CustomNode` 的 `data` 形状是 `CustomNodeData`，我们需要从 KGNode 派生：`{ label, nodeType, summary, complexity, isSelected, isHighlighted, ... }`

### 6.3 需要新写

- `_components/v2/GraphView.tsx`：React Flow 主视图（移植 + 适配）
- `_components/v2/LayerTabs.tsx`：顶部 Layer 切换条
- `_lib/v2/kgNodeToCustomNodeData.ts`：KGNode → CustomNodeData 适配器
- `_lib/v2/layerDetector.ts`：架构层启发式检测
- 工人化 ELK：可选，Day 6 做

## 7. 上下游影响

- 上游：图数据 API 零影响
- 横切：Sidebar / CodeViewer / 快捷键 / Theme / Immersive / I18n / TopNav 全部零影响
- 下游：codeset 其他 Tab（files / analysis / studio / qa 等）零影响

## 8. 结论

- 现状清晰，原型可直接抄的代码量 ≈ 1200 行（节点 + 算法）
- 工作主要是**适配 / 接线**而不是从 0 写
- 7 天窗口可行
- 进入设计
