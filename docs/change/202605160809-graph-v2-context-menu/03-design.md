# 03 方案设计 —— V2 节点右键菜单

## 文档信息

- Task ID: 202605160809-graph-v2-context-menu
- 日期: 2026-05-16

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A. 直接复制 _legacy/components/GraphContextMenu | 把旧 G6 版本搬到 _v2/，再改适配 | 改动小 | 旧组件耦合 G6 事件，搬过来还得拆，得不偿失 |
| B. 新写一个独立 NodeContextMenu | 按 V2 范式从零写一个 | 干净、与 V2 风格统一 | 多 ~170 行 |
| C. 走 sidebar 抽屉而不是浮层 | 右键就把侧栏切到该节点 | 极简实现 | 失去"就地操作"的核心价值，跟选中没区别 |

**选择 B。** 这条 rationale 跟 B2/B3/B4 一致：V2 跟 G6 物理隔离，复用旧组件就破隔离。

## 最终方案

### 文件级变更

1. 新增 `_v2/components/NodeContextMenu.tsx` —— 纯展示组件
   - Props：`x, y, node, filePath, isBookmarked, onFocus, onViewSource, onToggleBookmark, onRunAnalysis, onExplain, onClose, locale`
   - fixed 定位，简单 viewport clamp 防溢出
   - 内部 useEffect 注册 mousedown / keydown 监听做 outside-close / Esc-close
   - 按 `node.type` 派生 Analysis 项：Function/Method → callers/callees/impact；Interface → implementations/impact；Class/Struct/TypeAlias → interfacesOf/impact；Field/Variable → fieldAccess/impact；其他 → impact

2. 改 `_v2/components/V2GraphView.tsx`
   - props 接口加 `onNodeContextMenu?: (e: {clientX:number; clientY:number; nodeId:string}) => void`
   - 加 handler：`handleNodeContextMenuRF(event, node)`，过滤 `node.type === 'custom'`（只对业务节点弹），preventDefault，向上抛屏幕坐标 + nodeId
   - ReactFlow 组件加 `onNodeContextMenu={handleNodeContextMenuRF}`

3. 改 `_v2/V2GraphPage.tsx`
   - 新增 state：`contextMenu`
   - 新增 handler：`handleNodeContextMenu(e)` —— 设 state，同时调 `showNodeDetail(e.nodeId)` + 切 sidebar 到 info
   - 新增 derived：`contextMenuNode` （从 allNodes 里按 id 查 KGNode）
   - JSX 顶层渲染 `<NodeContextMenu>`，所有 callback 串到现有 handler：`onFocus → handleSearchSelect`、`onViewSource → setCodeViewerPath`、`onToggleBookmark → api.graph.bookmarks.{create,remove}` + invalidate query、`onRunAnalysis → handleRunAnalysis`、`onExplain → setExplainOpen(true)`
   - Esc handler 链最前加 `if (contextMenu) { setContextMenu(null); return }`
   - 给 `<V2GraphView>` JSX 加 `onNodeContextMenu={handleNodeContextMenu}` prop

### 数据流

```
[用户右键 custom node]
  → ReactFlow native contextmenu
  → handleNodeContextMenuRF(event, node) [V2GraphView]
       event.preventDefault()
       onNodeContextMenu?.({clientX, clientY, nodeId})
  → handleNodeContextMenu(e) [V2GraphPage]
       setContextMenu({x, y, nodeId})
       showNodeDetail(nodeId)   // sidebar 同步
       setSidebarTab('info')
  → <NodeContextMenu /> 渲染
       用户点菜单项 → 对应 handler → setContextMenu(null)
  或
  用户按 Esc / 点外部 → setContextMenu(null)
```

### 接口/数据结构/配置变更

- 无后端 API 变更
- 无新 GraphQL/REST 端点
- 无 schema 变更
- React Flow 的 `onNodeContextMenu` 是 v12 既有 API，无需升级

### 兼容性影响

- 不影响 `?engine=g6` 路径（physical isolation）
- 不影响其他 V2 浮层（Esc 链只是在头部插一个，不改动其他分支）

### 回滚方案

如出现问题，回滚单个 commit 即可；菜单功能完全是叠加层，删掉相关 state + JSX + V2GraphView 的 onNodeContextMenu 即可。不动任何已有 API。

### 验证方案

1. `next build` 必须通过（TS 类型 + lint）
2. 起 dev，用 headless chromium 走完：
   - 登录 → 进 graph
   - 点 layer tab 进入 layer detail
   - 点 container 展开
   - 派发 `contextmenu` 事件到第一个 custom node
   - 截图检查 `[role="menu"]` 存在
   - 抓菜单 items 列表，验证至少有 Focus / Bookmark / AI Explain / 至少一个 Analysis 项
3. 截图作为症状级证据保存到 `/tmp/ctxmenu.png`
