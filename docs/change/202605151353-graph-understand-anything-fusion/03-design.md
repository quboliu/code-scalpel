# 03 方案设计

## 文档信息

- Task ID: 202605151353-graph-understand-anything-fusion
- 日期: 2026-05-15
- 负责人: utm

## 1. 设计目标

- **视觉**：画布外（侧栏、面板、按钮、字体、滚动条）100% 还原原型黑金玻璃质感；画布内远景档 95%+；画布内聚焦档 100%
- **结构**：把当前 7 面板互斥 + 4 浮层收敛为 1 个 Info\|Files 双 Tab 侧栏 + 3 个画布内浮层（Bookmark / Timeline / Navigation 保留）+ 1 个底部 CodeViewer 抽屉
- **交互**：完整键盘快捷键体系 + Esc 逐层关闭 + ThemePicker 切主题
- **兼容**：所有既有深度能力（city-map LOD / Snapshot / CFG / 热力图 / Bookmark / Insights / Analysis / Catalog）零退化；`?legacy=1` 回滚通道
- **复用**：不破坏 `KGGraphRenderer` 外部接口；不升级框架；不引入新主框架级依赖
- **延展**：为后续 Tour / Persona / Domain View / Knowledge View / Mobile 预留扩展点

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A：**G6 纯 canvas + 节点 spec 改造** | 全部节点继续走 canvas，把视觉质感（光晕 / 玻璃 / 衬线）尽量在 canvas 内做近似 | 性能最优；改动局限在节点 spec | canvas 文本字偶 / `backdrop-filter` 模糊做不到；详情态信息密度受限 | 否（达不到用户期望的"细节质感"）|
| B：**全切 React Flow（DOM）** | 渲染器整体替换，最大化复用原型组件 | 视觉 100% 还原；可直接复制 CustomNode | city-map LOD / 视口裁剪 / Snapshot Diff 全部需要在新引擎重写；React 19 与 Next 14 (React 18) 不直接兼容；千节点性能下降 | 否（工期 + 既有能力损失）|
| C：**G6 双引擎：canvas 远景 + HTML 节点聚焦档**（折中）| 远景档保持 canvas，单一节点聚焦 / building 档切换到 G6 HTML 节点形态 | 远景档性能不变；聚焦档 100% 还原；既有 LOD / Snapshot / CFG 全部不动 | 实现复杂度上升；要管理两种节点形态的状态切换 | **是** |
| D：仅主题与侧栏改造，不动节点 | 只改 chrome | 改动最小、风险最低 | 用户期望的"深度融合"未达到——节点本体观感仍是旧的 | 否（与"深度融合"诉求不符）|

## 3. 最终方案

### 3.1 方案说明（C 路线展开）

#### 3.1.1 整体分层

```
┌────────────────────────────────────────────────────────────────┐
│  Layer 1：主题系统（globals.css + tailwind.config.js）           │
│  - 新增 [data-theme="dark-luxury"] 作用域变量                    │
│  - 新增 --color-node-* / --glass-* / --glow-* token             │
│  - 新增 glass / noise / kbd / animations utility 类             │
│  - 字体：DM Serif Display（heading）+ Inter（body）+            │
│         Maple Mono/JetBrains Mono（code）                        │
└────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────────┐
│  Layer 2：画布外 chrome（React + Tailwind）                     │
│  - 重构 page.tsx：Sidebar 收敛、浮层重组                         │
│  - 新增 Sidebar / CodeViewerDrawer / KeyboardShortcutsHelp /    │
│    ProjectOverview / NodeInfo / FileTree / ThemePicker          │
│  - 改造 GraphToolbar 视觉为玻璃面板                              │
└────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────────┐
│  Layer 3：画布内远景（G6 canvas 节点 spec）                      │
│  - 13 + 5 种语义节点色（与原型对齐）                              │
│  - 选中态：金棕外发光 + 1.5px 内描边                              │
│  - diff：red/amber 双色光晕                                       │
│  - dim-fade：未关联节点 opacity 0.25 + saturate 0.3              │
│  - 边样式：accent 30% 透明度 / 选中态高亮金棕                    │
└────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────────┐
│  Layer 4：画布内聚焦档（G6 HTML 节点）                            │
│  - 触发条件：① 用户双击聚焦；② 缩放到 building 档（zoom > T）；  │
│             ③ 节点处于 selected 状态                              │
│  - HTML 节点内容：衬线标题 + 类型徽章 + 文件路径 + 内联按钮组      │
│  - 切换策略：远景档仍用 canvas（性能保留），聚焦档动态切换         │
└────────────────────────────────────────────────────────────────┘
```

#### 3.1.2 主题系统（Layer 1）

**`web/app/src/app/globals.css` 新增段：**

```css
[data-theme="dark-luxury"] {
  color-scheme: dark;

  --background: 0 0% 4%;                 /* #0a0a0a */
  --foreground: 36 36% 94%;              /* #f5f0eb */
  --card: 0 0% 8%;                       /* #141414 */
  --card-foreground: 36 36% 94%;
  --primary: 32 50% 64%;                 /* #d4a574 金棕 */
  --primary-foreground: 0 0% 4%;
  --secondary: 0 0% 10%;
  --muted: 0 0% 10%;
  --muted-foreground: 30 14% 59%;        /* #a39787 */
  --accent: 32 50% 64%;
  --accent-foreground: 0 0% 4%;
  --destructive: 0 70% 60%;
  --border: 32 50% 64% / 0.12;
  --input: 32 50% 64% / 0.12;
  --ring: 32 50% 64%;

  /* 节点（结构图，13 种）*/
  --color-node-file: #4a7c9b;
  --color-node-function: #5a9e6f;
  --color-node-class: #8b6fb0;
  --color-node-module: #c9a06c;
  --color-node-concept: #b07a8a;
  --color-node-config: #5eead4;
  --color-node-document: #7dd3fc;
  --color-node-service: #a78bfa;
  --color-node-table: #6ee7b7;
  --color-node-endpoint: #fdba74;
  --color-node-pipeline: #fda4af;
  --color-node-schema: #fcd34d;
  --color-node-resource: #a5b4fc;

  /* 玻璃 / 光晕 / 噪点 / kbd 等 utility 变量 */
  --glass-bg: rgba(20, 20, 20, 0.8);
  --glass-bg-heavy: rgba(20, 20, 20, 0.95);
  --glass-border: rgba(212, 165, 116, 0.10);
  --glow-accent: rgba(212, 165, 116, 0.15);
  --glow-accent-strong: rgba(212, 165, 116, 0.40);
  --kbd-bg: rgba(212, 165, 116, 0.10);
  --diff-changed: #e05252;
  --diff-affected: #d4a030;
}

[data-theme="dark-luxury"] .glass {
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

[data-theme="dark-luxury"] .glass-heavy { background: var(--glass-bg-heavy); ... }

@keyframes fadeSlideIn { ... }
@keyframes slideUp { ... }
@keyframes accentPulse { ... }
```

**`tailwind.config.js` 扩展：**

```js
fontFamily: {
  sans: ['var(--font-sans)', 'Inter', 'system-ui', 'sans-serif'],
  serif: ['"DM Serif Display"', 'Georgia', 'serif'],
  mono: ['"Maple Mono"', '"JetBrains Mono"', '"Source Code Pro"', 'ui-monospace', 'monospace'],
},
colors: {
  ...,
  node: {
    file: 'var(--color-node-file)',
    function: 'var(--color-node-function)',
    /* ... 全部 13 + 5 */
  },
  glow: {
    accent: 'var(--glow-accent)',
    strong: 'var(--glow-accent-strong)',
  },
},
```

**作用域生效方式：**

- 全局根 `<html>` 默认不带 `data-theme`，保持 HuggingFace 亮色
- 进入 `/codesets/[id]/graph/` 时，在 graph 模块的最外层 wrapper 上加 `data-theme="dark-luxury"`（**仅作用于本路由树**），不影响 codeset 其他 Tab
- ThemePicker 写入 `localStorage` + 该 wrapper 的 `data-theme`，三档：dark-luxury / light / system
- URL `?legacy=1` 强制 light + 旧 7 面板架构

#### 3.1.3 侧栏架构（Layer 2 核心）

```
<Sidebar tab={sidebarTab} onTabChange={setSidebarTab}>
  <Sidebar.Tabs items={[
    { key: 'info',  label: 'Info',  icon: <Info /> },
    { key: 'files', label: 'Files', icon: <Folder /> },
  ]} />
  <Sidebar.Body>
    {sidebarTab === 'info' && (
      selectedNodeId ? <NodeInfo /> : <ProjectOverview />
    )}
    {sidebarTab === 'files' && <FileTree onSelectFile={openFileNode} />}
  </Sidebar.Body>
</Sidebar>
```

**`NodeInfo` 内部信息层级**（统一替代旧 NodeDetailPanel/EdgeDetailCard/GraphExplainPanel/AnalysisResultPanel 等四张卡片）：

```
┌────────────────────────────────────────┐
│  [类型徽章] 节点 displayLabel             │   衬线 H1
│  qualified_name · package               │   小字 mono
├────────────────────────────────────────┤
│  Summary（来自 raw.summary，无则隐藏）    │   段落
├────────────────────────────────────────┤
│  Edges (in/out 按 edgeType 分组折叠)     │
│  ▸ calls · 12                          │
│  ▸ called_by · 4                       │
├────────────────────────────────────────┤
│  ▸ 深入分析（折叠）                       │
│   - View CFG                            │
│   - Callers / Callees / Impact /        │
│     Implementations / Interfaces /      │
│     FieldAccess                         │
│   - Explain (AI)                        │
├────────────────────────────────────────┤
│  Actions:                               │
│   [查看源码]  [⭐ 收藏]  [⤢ 聚焦]         │
└────────────────────────────────────────┘
```

—— **Analysis 触发后**：结果不再单独占用一个右侧面板，而是**在画布上以子图浮层叠加**（沿用现有 `AnalysisResultPanel` 行为，但视觉重做为玻璃面板，定位在画布右下角），同时在 NodeInfo 顶部出现一个返回的 breadcrumb 卡片。

**`ProjectOverview`（无选中态时的 Info Tab 内容）**：包含项目名 / 节点总数 / 边总数 / 包数量 / 顶级 packages 列表 / Insights 概览（来自现 `api.graph.insights`）。沿用现 `GraphStatsSidebar` 的数据获取链路，重新排版为卡片。

#### 3.1.4 CodeViewer 抽屉（Layer 2 核心）

```
触发：① 点击 file 类型节点；② NodeInfo Actions 内 "查看源码" 按钮；③ 任何节点的 raw.file_path 存在时
关闭：Esc / 关闭按钮 / 再次点击触发节点

展开态：高度 = viewport 40%，从底部 slideUp(300ms ease-out)
       header：filename + language + lineCount + [⤢ Expand][× Close]
       body：复用 monaco-viewer 或 prism-react-renderer（建议 prism，体积更小、风格更贴合）

Expand 态：升级为 Dialog（Radix-UI 已具备），90vw × 90vh
         可继续 Esc / collapse 按钮回到抽屉态
```

数据来源：复用现有 `api.graph.fileContent`（如不存在则新增一个最小接口走 codeset 的文件读取）。本次为前端工作，**如后端缺接口则使用现有 `files/page.tsx` 已经在用的接口**（现状分析阶段已确认 `file-browser/monaco-viewer.tsx` 工作良好）。

#### 3.1.5 键盘快捷键体系（Layer 2 核心）

新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/_hooks/useKeyboardShortcuts.ts`：

```ts
export interface KeyboardShortcut {
  key: string
  shiftKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  description: string
  action: () => void
  category: 'General' | 'Navigation' | 'Tour' | 'View'
}

export function useKeyboardShortcuts(shortcuts: KeyboardShortcut[]) { ... }
```

`page.tsx` 顶层挂载快捷键集合：

| 键 | 行为 | 分类 |
| --- | --- | --- |
| `Shift+?` | 切换 KeyboardShortcutsHelp | General |
| `Esc` | 逐层关闭：PathFinder → CodeViewer expand → CodeViewer → 选中节点 → Catalog → Bookmark → Timeline → ContextMenu → ImmersiveMode | Navigation |
| `/` | 聚焦 SearchBar | Navigation |
| `d` | 切 diff 模式（已有，重接） | View |
| `f` | 切 FilterPanel | View |
| `e` | 切 ExportMenu | View |
| `p` | 切 PathFinder（NavigationPanel） | View |
| `b` | 切 BookmarkPanel | View |
| `t` | 切 TimelineSlider | View |
| `c` | 切 Catalog | View |
| `i` | 切 ImmersiveMode | View |
| `←` / `→` | Tour 上一步 / 下一步（暂不实现，留 hook） | Tour |

`KeyboardShortcutsHelp` Modal 列出全部条目，按 category 分组。

#### 3.1.6 G6 远景节点 spec（Layer 3）

`KGGraphRenderer` 内部增加节点 spec 工厂：

```ts
function buildNodeSpec(node: KGNode, isDark: boolean) {
  const accentColor = isDark ? 'rgba(212,165,116,1)' : '#9d6328'
  const nodeColor = `var(--color-node-${node.type})`   // 通过 G6 自定义属性映射

  return {
    type: 'rect',
    style: {
      fill: 'rgba(20, 20, 20, 0.85)',   // 玻璃近似（半透明深色）
      stroke: nodeColor,
      lineWidth: 1.5,
      radius: 8,
      shadowColor: nodeColor,
      shadowBlur: 0,                     // 默认无光晕
      labelText: shortenLabel(node.displayLabel, 24),
      labelFill: 'var(--color-text-primary)',
      labelFontFamily: 'Inter, system-ui, sans-serif',  // 远景档不用衬线（canvas 字偶问题）
      labelFontWeight: 500,
    },
    states: {
      selected: {
        shadowColor: accentColor,
        shadowBlur: 20,
        stroke: accentColor,
        lineWidth: 2,
      },
      hover: {
        shadowColor: accentColor,
        shadowBlur: 8,
      },
      dimmed: {
        opacity: 0.25,
      },
      'diff-changed': {
        shadowColor: 'var(--diff-changed)',
        shadowBlur: 16,
        stroke: 'var(--diff-changed)',
      },
      'diff-affected': {
        shadowColor: 'var(--diff-affected)',
        shadowBlur: 12,
      },
    },
  }
}
```

边样式同理切换为 `accent 30%` 透明度，选中态金棕高亮。

#### 3.1.7 G6 HTML 节点聚焦档（Layer 4，关键创新）

G6 v5 支持自定义 `html` 节点类型。本方案使用 G6 的 `dom` 渲染器混合策略：

```ts
// GraphRenderer.tsx 内部
graph.setNode(nodeId, {
  type: node.id === focusedNodeId ? 'html-luxury' : 'rect',
  // ...
})

// 自定义 html-luxury 节点：内部就是 React 渲染
function HtmlLuxuryNode({ data }: { data: KGNode }) {
  return (
    <div className="
      glass-heavy rounded-lg px-4 py-3
      border-l-[3px]
      shadow-[0_0_24px_var(--glow-accent-strong)]
      animate-fade-slide-in
      min-w-[240px] max-w-[320px]
    " style={{ borderLeftColor: `var(--color-node-${data.type})` }}>
      <div className="flex items-center gap-2 mb-1">
        <span className="text-[10px] uppercase tracking-wider font-mono"
              style={{ color: `var(--color-node-${data.type})` }}>
          {data.type}
        </span>
        {data.raw?.complexity && <Badge>{data.raw.complexity}</Badge>}
      </div>
      <h3 className="font-serif text-base text-text-primary leading-tight">
        {data.displayLabel}
      </h3>
      <div className="text-xs text-text-secondary font-mono mt-1 truncate">
        {data.raw?.file_path}
      </div>
      <div className="flex gap-2 mt-2">
        <button onClick={onViewSource} className="kbd-button">查看源码</button>
        <button onClick={onAnalyze} className="kbd-button">分析</button>
      </div>
    </div>
  )
}
```

**切换策略**：
- 远景档（zoom < 1.5）→ 全 canvas
- 聚焦档（zoom ≥ 1.5 或单节点 selected）→ **仅** selected / focused 节点切换为 html-luxury，其余仍是 canvas
- 这样性能开销可控（最多 1–3 个 HTML 节点同时存在）

**事件 / 坐标 / 层级处理**：
- 坐标：G6 v5 的 `html` 节点和 `rect` 节点共享同一坐标系，无需额外计算
- 事件：HTML 节点内的 onClick 用 `stopPropagation()` 防止与 canvas 事件竞争
- 层级：用 z-index 把 selected 的 HTML 节点抬到最上（G6 通过 `combo`/`order` API 实现）

#### 3.1.8 文件树（Layer 2）

参考原型 `FileExplorer.tsx`：用 graph 节点的 `filePath` / `raw.file_path` 构造文件树。

```ts
// _lib/buildFileTree.ts
export interface FileEntry {
  name: string
  path: string
  type: 'folder' | 'file'
  children: FileEntry[]
  nodeId?: string         // 关联的图节点 id（点击可定位 + 高亮）
}

export function buildFileTree(nodes: KGNode[]): FileEntry[] { ... }
```

视觉复用 `components/file-browser/file-tree-item.tsx` 的展开/折叠交互，但替换颜色 token 为黑金。

#### 3.1.9 浮层与画布内组件保留策略

| 组件 | 处理 |
| --- | --- |
| `BookmarkPanel` | 保留为画布右侧浮层（绝对定位），视觉重做为玻璃面板 |
| `NavigationPanel` (PathFinder) | 改造为居中 Modal（Radix Dialog），与原型 PathFinderModal 一致 |
| `TimelineSlider` | 保留为画布底部浮层（Sticky bottom），视觉重做 |
| `EdgeDetailCard` | 取消独立浮层，作为 NodeInfo 的"边详情"模态子视图（点击边后 Sidebar 切到 Info Tab，显示边详情卡片）|
| `GraphContextMenu` | 视觉重做为玻璃菜单（保留功能完整）|
| `GraphLegend` | 视觉重做为左下角折叠卡片 |
| `ZoomControl` | 视觉重做（已有 zoom 滑块），右下角 |
| `InlineCatalogPanel` | 沉到 Sidebar 之外的画布内分屏（已有），视觉重做 |
| `CFGModal` | 保留为独立 Dialog，视觉重做 |
| `GraphToolbar` | 顶部，玻璃面板风格 |

### 3.2 选择理由

- **C 路线（混合渲染）**是唯一既能实现"用户期望的视觉质感"又能保留"city-map LOD / Snapshot / CFG / 热力图等深度能力"的路径
- **不动渲染器外部接口**（`KGGraphRenderer` props/handle 不变）→ `page.tsx` 的编排可以独立演进，回滚成本最小
- **主题作用域限制在 graph 模块路由**→ 不影响 codeset 其他 Tab 与全站，灰度风险最低
- **侧栏统一**→ 一次性收敛 7 面板互斥逻辑，代码可维护性显著上升
- **DM Serif Display 仅用于画布外**→ 规避 canvas 文本字偶 / 字间距差异

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（新增） | `_components/sidebar/{Sidebar,Tabs,Body}.tsx` | Info\|Files 双 Tab 容器 |
| 代码（新增） | `_components/sidebar/Info/{ProjectOverview,NodeInfo,EdgeInfo}.tsx` | Info Tab 内容 |
| 代码（新增） | `_components/sidebar/Files/{FileTree,FileTreeItem}.tsx` | Files Tab 内容 |
| 代码（新增） | `_components/CodeViewerDrawer.tsx` | 底部抽屉 + 全屏 Modal |
| 代码（新增） | `_components/KeyboardShortcutsHelp.tsx` | 快捷键 Help Modal |
| 代码（新增） | `_components/ThemePicker.tsx` | 主题切换 |
| 代码（新增） | `_hooks/useKeyboardShortcuts.ts` | 快捷键 hook |
| 代码（新增） | `_lib/buildFileTree.ts` | 由图节点派生文件树 |
| 代码（新增） | `components/kg-graph/html-nodes/LuxuryHtmlNode.tsx` | G6 HTML 节点 |
| 代码（修改） | `components/kg-graph/GraphRenderer.tsx` | 新增节点 spec 工厂、HTML 节点注册、state 切换 |
| 代码（修改） | `app/(dashboard)/codesets/[id]/graph/page.tsx` | 编排逻辑收敛、引入新组件、挂载快捷键 |
| 代码（修改） | `_components/GraphToolbar.tsx` | 视觉重做为玻璃面板 |
| 代码（修改） | `_components/{GraphContextMenu,GraphLegend,ZoomControl,BookmarkPanel,NavigationPanel,TimelineSlider,CFGModal}.tsx` | 视觉重做（保留行为）|
| 代码（删除/合并） | `_components/{NodeDetailPanel,GraphStatsSidebar,EdgeDetailCard,GraphExplainPanel,AnalysisResultPanel,InlineCatalogPanel}.tsx` 部分代码 | 合并进新 Sidebar 子组件 |
| 代码（修改） | `graph.module.css` | 清理旧亚麻色 token；只保留结构 |
| 配置 | `app/globals.css` | 新增 `[data-theme="dark-luxury"]` 段 + glass/noise/kbd/animations utility |
| 配置 | `tailwind.config.js` | 新增 `serif` fontFamily / `node-*` 颜色 token |
| 字体资源 | 引入 `@fontsource/dm-serif-display`（或本地 woff2） | DM Serif Display |
| 接口 | 无 | 后端零变更 |
| 部署 | 无 | 跟随主仓 |
| 文档 | `docs/change/202605151353-graph-understand-anything-fusion/` 五份 + `commands.md` | 本次任务文档 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

无。所有后端接口零变更。

### 5.2 数据结构变更

- `KGNode` 不变；但读取 `raw.file_path` / `raw.summary` / `raw.complexity` 等字段（这些已有）
- 新增前端类型 `FileEntry`（仅本路由内部使用，不进 `_lib/types.ts` 全局区）

### 5.3 配置变更

- `globals.css`：新增 `[data-theme="dark-luxury"]` ~80 行
- `tailwind.config.js`：新增 `serif` fontFamily + `colors.node.*` ~30 行
- `package.json`：依赖增加 `@fontsource/dm-serif-display` 一项

## 6. 兼容性影响

- **向后兼容**：`?legacy=1` URL 参数强制走旧 7 面板架构 + 亮色主题；ThemePicker localStorage 保留用户偏好
- **前端兼容**：React 18 / Next 14 / Tailwind v3 不动；新增依赖仅 `@fontsource/dm-serif-display`（纯 CSS / 字体文件）
- **数据兼容**：图数据格式零变更
- **部署兼容**：构建产物体积预估增加 ~50KB（字体）；首屏 LCP 影响 < 30ms（字体可异步加载）

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| G6 HTML 节点与 canvas 节点混用导致事件 / 坐标 / 层级冲突 | 详情档功能异常 | Layer 4 单独阶段交付；先在 large-graph fixture 单 mock 节点跑通；混合模式下保持 selected 节点最多 3 个 HTML 形态 | 浏览器 Console 报错、节点点击 / 拖拽 / 缩放手感 |
| city-map fixed-position 模式下 HTML 节点坐标抖动 | 视觉跳动 | G6 dom renderer 在 fixedPositions 路径下走相同坐标变换，需用 fixture 验证 | 缩放/平移时的视觉稳定性 |
| DM Serif Display 加载延迟导致 FOIT/FOUT | 首屏闪烁 | 用 `@fontsource/dm-serif-display` + `font-display: swap`；首屏先用 `Georgia` fallback | LCP / CLS |
| 黑金主题下勾选低对比度字段（如 muted 文本）可读性差 | 可访问性回退 | 用 axe DevTools 抽查；保证主要文本 contrast ≥ 4.5:1 | a11y audit |
| 七面板合并后用户找不到 CFG / Snapshot 入口 | 老用户上手成本 | 工具栏保留入口图标 + 快捷键 + NodeInfo 内"深入分析"折叠区 | 用户反馈、点击埋点 |
| 节点颜色与 city-map 9 色不一致 | city-map 视觉退化 | city-map 模式下走自己的 colorMap（不混用），主题切换不影响 | city-map 模式抽查 |

## 8. 回滚方案

### 8.1 回滚条件

- 用户主观反馈视觉效果不满意
- 性能回退（large-graph fixture 3000 节点 FPS < 30）
- 关键功能（city-map / Snapshot / CFG）行为异常

### 8.2 回滚步骤

**软回滚（运行时）**：

1. 用户在 URL 加 `?legacy=1`，立即回到旧架构 + 亮色主题
2. 或在 ThemePicker 选 "light" → 黑金主题关闭，但侧栏 / CodeViewer / 快捷键仍生效
3. 或在 ThemePicker 选 "legacy" → 完全回到 commit-before-merge 的行为（保留作为应急开关）

**硬回滚（代码）**：

1. `git revert <feature-commit-range>`
2. 或回退到 feature 分支合并前的 `main` HEAD
3. 已加入的 `_components/sidebar/` 等新目录会被一并删除
4. 字体依赖 `@fontsource/dm-serif-display` 保留无害（仅 ~50KB），可选择性 `pnpm remove`

### 8.3 回滚影响

- 软回滚：零数据丢失；用户偏好回到默认亮色
- 硬回滚：本次新增 / 修改的所有前端代码移除；数据层零影响

## 9. 验证方案

### 9.1 构建验证

- `pnpm --filter code-scalpel-web build` 通过
- `pnpm --filter code-scalpel-web lint` 通过
- TypeScript `tsc -b` 严格模式通过

### 9.2 测试验证

- 新增单测：`_lib/buildFileTree.test.ts`（树构造、normalize、bestNodeForPath）
- 新增单测：`_hooks/useKeyboardShortcuts.test.ts`（键位匹配、修饰键、Esc 优先级）
- 视觉回归（可选）：用 Playwright 在 large-graph fixture 下截图对比

### 9.3 冒烟验证（**症状级**，每一项都对应一个 AC）

| 验收项 | 验证方式 |
| --- | --- |
| AC-1 主题切换 | 浏览器进入 `/codesets/<id>/graph`，肉眼确认黑金；ThemePicker 切换；`?legacy=1` 切换 |
| AC-2 Info\|Files 侧栏 | 空闲态 Info 展示 ProjectOverview；点击节点切换为 NodeInfo；切到 Files Tab 看到文件树；点击文件树定位节点 |
| AC-3 节点视觉 | 在每种 nodeType 至少 1 个样本上肉眼确认颜色与原型一致；选中态金棕光晕；diff 模式下 red/amber 节点高亮 |
| AC-4 HTML 节点详情档 | 双击任意节点 → 该节点切换为 HTML 形态；缩放至 zoom ≥ 1.5 时 selected 节点切换；内部衬线标题可见、按钮可点 |
| AC-5 CodeViewer 抽屉 | 点击 file 节点 → 抽屉 slideUp；Expand → 全屏 Modal；Esc 关闭 |
| AC-6 键盘快捷键 | 每个快捷键键位实测；`?` 打开 Help；Esc 逐层关闭顺序正确 |
| AC-7 既有能力 | city-map mode 切换、Snapshot Timeline、CFG Modal、Bookmark 增删、热力图、Insights drilldown、6 种 Analysis、Path Find、Catalog、Export、Brush 多选、Undo/Redo 全部行为不变 |
| AC-8 性能 | large-graph fixture 3000 节点；Chrome Performance 录屏 5 秒缩放 / 平移；FPS ≥ 55 |
| AC-9 回滚 | `?legacy=1` URL 切换 |

### 9.4 监控观察点

- 前端 Console error 数（应为 0）
- LCP / CLS（Performance Monitor）
- 用户埋点（如已有）：节点点击率 / CodeViewer 打开率 / 快捷键使用率（可选新增）

## 10. 分阶段实施

为了让每个阶段都有独立的视觉反馈点 + 可回滚边界，建议按以下五个阶段交付：

| 阶段 | 范围 | 交付物 | 预估工作量 |
| --- | --- | --- | --- |
| **P1：主题系统** | globals.css 新增 dark-luxury 作用域、tailwind config 扩展、字体引入、ThemePicker 组件、Wrapper 在 `/graph` 根注入 `data-theme` | 进入图谱页是黑金主题，但侧栏仍是旧的；可切回亮色 | 1 天 |
| **P2：侧栏架构** | Sidebar 容器 + Tabs + Info(ProjectOverview/NodeInfo/EdgeInfo) + Files(FileTree) + page.tsx 编排重构 + GraphToolbar 视觉重做 | 右侧 360px Info\|Files 侧栏完整运作；旧 7 面板合并完成 | 2 天 |
| **P3：CodeViewer + 键盘快捷键** | CodeViewerDrawer + Expand Modal + useKeyboardShortcuts + KeyboardShortcutsHelp | 底部抽屉 + 全套快捷键 + Help Modal | 1.5 天 |
| **P4：节点视觉远景档 + HTML 聚焦档** | GraphRenderer 内 node spec 工厂、state 配色、html-luxury 节点注册、selected/focused 切换策略 | 远景档玻璃感节点 + 聚焦档 HTML 详情节点 | 2 天 |
| **P5：浮层重做与收尾** | BookmarkPanel/NavigationPanel/TimelineSlider/GraphContextMenu/GraphLegend/ZoomControl/CFGModal 视觉重做；i18n 文案补齐；冒烟用例跑全 | 全模块视觉一致；AC 全过 | 1.5 天 |

合计预估 8 天，可按用户反馈在 P1 / P2 / P3 之间穿插 review。

## 11. 设计结论

- **是否可实施**：是
- **实施边界**：严格限制在 `web/app/src/app/(dashboard)/codesets/[id]/graph/`、`web/app/src/components/kg-graph/`、`web/app/src/app/globals.css`、`web/app/tailwind.config.js`、`web/app/package.json` 五处
- **需补充事项**：
  1. P4 启动前需在 G6 v5 文档上确认 `html` 节点类型在我们当前版本（`@antv/g6: ^5.0.25`）上的 API；如版本过旧需小版本升级
  2. ThemePicker 是否做"system"档（跟随 `prefers-color-scheme`）等用户在 P1 review 时决定
  3. CodeViewer 的源码来源——如现有 `api.graph.fileContent` 不存在则需补充一个最小读取接口（属于本次"前端为主"任务，但可能需要 1 个后端联动 PR）
