# 02 现状分析 —— V2 节点右键菜单

## 文档信息

- Task ID: 202605160809-graph-v2-context-menu
- 日期: 2026-05-16

## 当前 V2 已有的节点操作分布

| 操作 | 当前入口 | 位置 |
| --- | --- | --- |
| 聚焦节点 | 侧栏 NodeInfo 顶部 "Focus" 按钮 | `_v2/components/Sidebar/NodeInfo` |
| 查看源码 | 侧栏 NodeInfo "View source" 按钮 | 同上 |
| 收藏/取消收藏 | 侧栏 NodeInfo star 图标 + Bookmark 抽屉 | 同上 + `BookmarkPanel.tsx` |
| AI 解释 | 顶栏 Explain 按钮 | `V2GraphPage.tsx` |
| Analysis（6 种） | 侧栏 NodeInfo "DEEP ANALYSIS" 区域按钮 | NodeInfo + `AnalysisPanel.tsx` |

问题：所有操作都依赖**先选中节点**，再去侧栏找按钮。右键菜单可以把"选中 + 操作"合并为一步。

## React Flow 节点右键 API

`@xyflow/react` 提供 `onNodeContextMenu?: (event: React.MouseEvent, node: Node) => void`，触发条件就是原生 `contextmenu`。回调里需要：
- `event.preventDefault()` 阻止浏览器默认菜单
- 从 `event.clientX/Y` 拿屏幕坐标供菜单浮层定位

`V2GraphView.tsx` 现在只接了 `onNodeClick`，没接 `onNodeContextMenu` —— 这一层要新增 prop 并向上抛出 `{clientX, clientY, nodeId}`。

## V2GraphPage.tsx 的状态与浮层管理范式

现有浮层 state 都集中在 V2GraphPage：

```ts
const [detail, setDetail] = useState<{ node: KGNode } | null>(null)
const [edgeDetail, setEdgeDetail] = useState<...>(null)
const [keyboardHelpOpen, setKeyboardHelpOpen] = useState(false)
const [bookmarkPanelOpen, setBookmarkPanelOpen] = useState(false)
const [analysisPanelOpen, setAnalysisPanelOpen] = useState(false)
const [pathFinderOpen, setPathFinderOpen] = useState(false)
const [explainOpen, setExplainOpen] = useState(false)
const [codeViewerPath, setCodeViewerPath] = useState<string | null>(null)
```

按这个范式，新增 `contextMenu` state 是最一致的做法：

```ts
const [contextMenu, setContextMenu] = useState<{ x:number; y:number; nodeId:string } | null>(null)
```

## 浮层 Esc 关闭链

`V2GraphPage.tsx` 里 shortcuts 数组 的 Esc handler 顺序：keyboardHelp → codeViewerExpanded → codeViewerPath → analysisPanel → pathFinder → bookmarkPanel → explain。新增 contextMenu 必须排在最前（它生命周期最短，且通常是用户唯一想关的东西）。

## 现有可复用资源

- `handleSearchSelect(node)`：从 SearchBox 复用，已经实现"切到 node 所在 layer + 展开 container + 高亮 + setDetail" —— 完美匹配 "Focus" 行为
- `handleRunAnalysis(kind)`：从 NodeInfo DEEP ANALYSIS 复用，已经把 6 种 analysis 适配到统一的 AnalysisPanel
- `bookmarkedQnames`（Map<qname, id>）+ `api.graph.bookmarks.{create,remove}` + `queryClient.invalidateQueries(['graph-bookmarks', projectId])` —— 已经在 BookmarkPanel/NodeInfo 共用
- `getNodeFilePath(node)`：现有 helper，封装了 file_path 派生逻辑（含 deriveSyntheticPath 兜底）
- `nodeQname(node)`：现有 helper

## 设计层结论

右键菜单**几乎不需要新业务逻辑**，只是一个 UI 聚合层 + 一根右键事件链。所有真正的"动作"都已经在 V2 范式里就位，B5 主要是 wire-up。
