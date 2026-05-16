# 03 方案设计

## 文档信息

- Task ID: 202605152221-graph-react-flow-migration
- 日期: 2026-05-15
- 负责人: utm

## 1. 设计目标

- **7 天内拿出第一版能看的节点**——核心目标，受时间窗约束
- React Flow 上 100% 复刻原型节点 + Layer 容器 + ELK 布局
- 与上次 chrome 工作（P1/P2/P3/P5）无缝接合
- 双引擎并存，URL 切换；旧 G6 深度功能完全保留
- 为 Phase B（10000+ 节点 WebGL 兜底）预留扩展点

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接抄原型，照搬整套 store + GraphView | 工期最短 | store 用 Zustand，与我们当前 useState 不一致；耦合大；不容易剪枝 | 否 |
| B | **基于原型抄节点组件 + 算法 utils，自己写 V2GraphView 串起来**（推荐）| 工期可控、剪枝灵活、保留我们 page.tsx 当前编排模式 | 需要把 store 状态降级到 useState | **是** |
| C | 用 React Flow 从 0 自己写所有节点 + 布局 | 完全自主可控 | 工期 2-3 倍，且大概率比原型做得差 | 否 |
| D | 双引擎不并存，直接替换 G6 | 代码量少 | 丢掉 city-map / Snapshot / CFG / 热力图等已经投入的工作 | 否 |

## 3. 最终方案

### 3.1 整体架构

```
┌──────────────────────────────────────────────────────────────────────┐
│ /codesets/[id]/graph/page.tsx                                          │
│  - resolveEngine(): 'rf' (默认) | 'g6' (?engine=g6)                    │
│  - 共享 state: selectedNodeId / detail / edgeDetail / sidebarTab /      │
│                theme / codeViewerPath / activeLayerId /                 │
│                expandedContainers / detailLevel                          │
│  - 共享 chrome: GraphToolbar / Sidebar / CodeViewerDrawer /             │
│                 KeyboardShortcutsHelp / ThemePicker                     │
└─────────────────┬──────────────────────────────────────────────────────┘
                  │
        ┌─────────┴─────────────┐
        ▼                       ▼
  ┌─────────────┐         ┌─────────────────────────────┐
  │  G6 引擎    │         │  React Flow 引擎 (V2，默认) │
  │ (?engine=g6)│         │                             │
  │             │         │ ┌──────────────────────────┐│
  │ KGGraph     │         │ │ V2GraphView              ││
  │ Renderer    │         │ │ ├ LayerTabs              ││
  │             │         │ │ ├ ReactFlow              ││
  │ + city-map  │         │ │ │  ├ CustomNode (信息卡)  ││
  │ + Snapshot  │         │ │ │  ├ ContainerNode (容器) ││
  │ + CFG       │         │ │ │  ├ LayerClusterNode    ││
  │ + 热力图    │         │ │ │  └ PortalNode 等       ││
  │ + Bookmark  │         │ │ ├ Background / Controls   ││
  │ + Insights  │         │ │ └ MiniMap                ││
  │ + Analysis  │         │ └──────────────────────────┘│
  └─────────────┘         └─────────────────────────────┘
```

### 3.2 数据流

```
KGNode[] / KGEdge[] (后端 api.graph.get)
    │
    ▼
[kgNodeToCustomNodeData] → CustomNodeData[]
    │
    ├──→ [layerDetector] → 节点的 layerId 标签
    │
    ├──→ [containers.deriveContainers] → DerivedContainer[]
    │      (按文件夹 / Louvain 社区聚合)
    │
    ├──→ [activeLayerId / expandedContainers / detailLevel filter]
    │      → 可见节点子集 visibleNodes
    │
    ├──→ [layout.nodesToElkInput] → ElkInput
    │
    ├──→ [elk-layout.applyElkLayout] (异步，可 worker)
    │      → Node[] (with x, y)
    │
    └──→ ReactFlow nodes / edges
```

### 3.3 节点 React 组件清单（移植自原型）

| 组件 | 用途 | 视觉关键点 |
| --- | --- | --- |
| `CustomNode` | 普通节点（file / function / class / ...） | 左 3px 色条 + 类型徽章 + 衬线大字 + summary 一行 |
| `ContainerNode` | 折叠态聚合容器 | 半透明大盒子，角标 child count |
| `LayerClusterNode` | 架构 Layer 集群头 | 全宽度 banner，layer name + 描述 |
| `PortalNode` | 跨层入口节点 | 圆形、金棕勾边、指示"点这里进另一层" |
| `FlowNode` | Domain 流程（暂不接业务）| Day 2-3 移植但不接业务，留 v2 |
| `StepNode` | Domain 步骤（暂不接业务）| 同上 |
| `DomainClusterNode` | Domain 集群（暂不接业务）| 同上 |

### 3.4 关键状态

新增到 `page.tsx`（双引擎共享）：

```tsx
// engine resolution
const [engine, setEngine] = useState<'rf' | 'g6'>('rf')
// V2 LOD state
const [activeLayerId, setActiveLayerId] = useState<string | null>(null)  // null = overview (所有 layer)
const [expandedContainers, setExpandedContainers] = useState<Set<string>>(new Set())
const [detailLevel, setDetailLevel] = useState<'file' | 'class' | 'function'>('file')
const [v2GroupingStrategy, setV2GroupingStrategy] = useState<'folder' | 'community' | 'none'>('folder')
```

### 3.5 LOD 三档默认行为

| 视图档 | 触发 | 同屏节点数 | 显示内容 |
| --- | --- | --- | --- |
| Overview | 首屏，未选 layer | 5-15 个 LayerCluster + 50-100 个 ContainerNode 折叠 | "系统架构图"——看 Layer 之间的关系 + 每个 Layer 内多少 container |
| Layer Detail | 用户点了某个 Layer Tab | 50-200 节点 | 该 Layer 内的 container 全部默认折叠，按需展开 |
| Container Detail | 用户展开了某个 container | +30-100 节点 | 展开 container 内部，看真正的 CustomNode 信息卡片 |

### 3.6 路由 / URL 参数

| URL | 行为 |
| --- | --- |
| `/graph` | 默认进入 React Flow（rf）|
| `/graph?engine=g6` | 旧 G6 引擎兜底，能看 city-map / Snapshot / CFG / 热力图等 |
| `/graph?legacy=1` | 沿用上次任务的约定，强制 light 主题（与 engine 正交，可叠加）|

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 配置 | `package.json` +4 deps | `@xyflow/react ^12`, `elkjs ^0.9`, `graphology ^0.25`, `graphology-communities-louvain ^2` |
| 代码（新增） | `_lib/v2/types.ts` | CustomNodeData / ContainerData 等 React Flow data 形状 |
| 代码（新增） | `_lib/v2/layerDetector.ts` | LAYER_PATTERNS + detectLayers(nodes) |
| 代码（新增） | `_lib/v2/containers.ts` | 抄原型 utils/containers.ts |
| 代码（新增） | `_lib/v2/louvain.ts` | 抄原型 utils/louvain.ts |
| 代码（新增） | `_lib/v2/elkLayout.ts` | 抄原型 utils/elk-layout.ts + layout.ts 合并 |
| 代码（新增） | `_lib/v2/kgNodeToCustomNodeData.ts` | KGNode → CustomNodeData 适配器 |
| 代码（新增） | `_components/v2/nodes/CustomNode.tsx` | 抄原型，token 适配 P1 主题 |
| 代码（新增） | `_components/v2/nodes/ContainerNode.tsx` | 抄原型 |
| 代码（新增） | `_components/v2/nodes/LayerClusterNode.tsx` | 抄原型 |
| 代码（新增） | `_components/v2/nodes/PortalNode.tsx` | 抄原型 |
| 代码（新增） | `_components/v2/V2GraphView.tsx` | 主视图，串联节点 + 布局 + 状态 |
| 代码（新增） | `_components/v2/LayerTabs.tsx` | 顶部 Layer 切换条 |
| 代码（新增） | `_components/v2/DetailLevelSwitcher.tsx` | file / class / function 三档切换 |
| 代码（修改） | `page.tsx` | 增加 engine state；条件渲染 V2GraphView vs KGGraphRenderer；新增 LOD state |
| 代码（修改） | `app/globals.css` | 复用 P1 token；新增 React Flow 必要的全局 css overrides |
| 代码（修改） | `_components/sidebar/ProjectOverview.tsx` | 增加"Layer 分布"卡片（v2 模式下显示） |
| 文档 | 5 份 task 文档 + commands.md + screenshots/ | 跟上次任务一样 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

无后端变更。

### 5.2 数据结构变更（前端内部）

```ts
// _lib/v2/types.ts
export interface CustomNodeData {
  label: string
  nodeType: string         // file/function/class/...（原型 NodeType 子集）
  summary: string          // AI 生成的描述（v1 fallback: type + package）
  complexity: 'simple' | 'moderate' | 'complex'
  isSelected: boolean
  isHighlighted: boolean
  isDiffChanged?: boolean
  isDiffAffected?: boolean
  onNodeClick?: (id: string) => void
  // ...
}

export interface ContainerData {
  containerId: string
  name: string
  childCount: number
  strategy: 'folder' | 'community'
  colorIndex: number
  isExpanded: boolean
  hasSearchHits: boolean
  onToggle: (id: string) => void
}
```

### 5.3 配置变更

`package.json` `dependencies` 新增：

```json
"@xyflow/react": "^12.0.0",
"elkjs": "^0.9.3",
"graphology": "^0.25.4",
"graphology-communities-louvain": "^2.0.1"
```

## 6. 兼容性影响

- **向后兼容**：`?engine=g6` 完整保留所有旧能力（city-map / Snapshot / CFG / 热力图 / Bookmark / Insights / Analysis）；`?legacy=1` 仍然回亮色主题
- **前端兼容**：React 18 / Next 14 / Tailwind v3 不动；新增依赖与现有 React 版本兼容验证过（`@xyflow/react` v12 明确支持 React 18）
- **数据兼容**：无变更
- **部署兼容**：包体积 +400KB（dynamic import 后 LCP 影响 < 50ms）

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| ELK 异步布局首屏 5-10s | 用户感觉卡 | Day 1 spike 量化；如果卡：worker 化 + 骨架屏 | LCP / 首屏 → fitView 时长 |
| `@xyflow/react` v12 与 Next 14 SSR mismatch | hydration warning | `'use client'` + dynamic import | Console hydration warning |
| Layer 启发式识别率低 | 分组不准 | 提供"按文件夹 / 按社区 / 不分组"三档切换；用户兜底 | Day 4 截图给用户确认 |
| 双引擎共享 state 同步 bug | 切引擎丢失选中态 | 顶层 state 放 page.tsx；两引擎都读它 | Day 4 联调 |
| ELK fallback 处理（dangling edge / 自引用 / 容器循环引用） | 布局崩 | 抄原型 elk-layout.ts 的 repairElkInput | Day 1 spike 跑 fixture |
| 7 天工期不够 | 延期 | Day 1 完成 spike 后立即截图给用户验收范围；超时砍 Persona / FlowNode 等可选项 | 每日截图 |

## 8. 回滚方案

### 8.1 回滚条件

- React Flow 视图在用户主观看法上不如预期
- 性能在真实业务数据上崩盘
- 7 天到期未达 AC-1

### 8.2 回滚步骤

**软回滚**（运行时）：
1. 用户在 URL 加 `?engine=g6` → 立即回到旧 G6 视图，保留 chrome
2. 或回到上次任务的截图状态（chrome OK，节点是 G6 几何形状）

**硬回滚**（代码）：
1. `git revert <feature-commit-range>` 撤销 React Flow 迁移所有 commit
2. 上次 P1/P2/P3/P5 chrome 保留不动
3. 卸 4 个新增依赖（`npm uninstall ...`）

### 8.3 回滚影响

- 软回滚：零数据丢失；用户体验回到上次任务结束态
- 硬回滚：本次新增前端代码移除；包体积回收

## 9. 验证方案

### 9.1 构建验证

- `./node_modules/.bin/next build` 通过；TS 严格、lint 通过
- 包大小不增加 > 500KB

### 9.2 测试验证

- 新增单元测试：`_lib/v2/layerDetector.test.ts`、`_lib/v2/containers.test.ts`（抄原型测试用例）

### 9.3 冒烟验证（症状级）

| 验收项 | 验证方式 |
| --- | --- |
| AC-1 7 天内拿到第一版能看的节点 | Day 7 截图：go-etcd 数据在 React Flow 视图下显示信息卡片 |
| AC-2 信息卡片视觉 | 与原型 `assets/overview.png` 1:1 比对 |
| AC-3 Layer 容器分组 | 截图：节点确实包在 LayerCluster + Container 大盒子里 |
| AC-4 ELK 布局 | 截图：节点不重叠、有层级感 |
| AC-5 / AC-6 性能 | Chrome Performance 录屏 5s 滚动 + 缩放，量化 FPS |
| AC-7 双引擎切换 | `?engine=g6` 截图：旧 G6 视图照常 |
| AC-8 旧 chrome 沿用 | 截图：Sidebar / CodeViewer / KeyboardHelp 仍工作 |
| AC-9 真实数据可用 | go-etcd + gin 两个项目各截一张 |

### 9.4 监控观察点

- 前端 Console error / warn 数（应为 0）
- LCP / CLS（dev tools）
- React Flow 内部警告（hydration / unknown node type 等）

## 10. 7 天实施分期

| 日 | 任务 | 交付物 | AC |
| --- | --- | --- | --- |
| Day 1 | 装依赖 + Spike PoC：3000 节点 fixture + CustomNode + ELK 跑通 | 一张"3000 节点 + 信息卡片"截图，可缩放 | AC-2、AC-5（粗）|
| Day 2 | 移植 ContainerNode + 容器折叠状态 + LayerClusterNode | 一张"5 个 Layer + 容器折叠态"截图 | AC-3 |
| Day 3 | LayerTabs + activeLayerId 切换 + Detail Level 切换 | 一张"切到 Service Layer 后展开 1 个 container"截图 | AC-3 |
| Day 4 | 接业务数据 + 双引擎并存 + Sidebar 联动 | go-etcd 真实数据截图；`?engine=g6` 截图 | AC-7、AC-9 |
| Day 5 | 边聚合（跨层 / Portal）+ 边样式 + diff/hover/selected state | 截图：选中节点 + 高亮路径；diff 模式 | AC-2 完整 |
| Day 6 | 性能验证（3000 节点 fixture） + Chrome Performance 录屏 + ELK Worker | FPS 报告 | AC-5、AC-6 |
| Day 7 | 04-verification.md / 05-delivery.md / commands.md / 截图归档 / commit + push | 交付文档 + 提交 | AC-1 |

## 11. 设计结论

- **是否可实施**：是
- **实施边界**：严格限制在 `web/app/src/app/(dashboard)/codesets/[id]/graph/` 路由树内 + `package.json`
- **需补充事项**：无（关键决策都已经在调研阶段拍板）
