# 03 方案设计

task: 202606022225-draw-source-view-modes

## 最终方案

### 视图模式
新增类型 `DrawViewMode = 'preview' | 'source' | 'split'`，仅作用于 `code` 引擎。

- `preview`：现 `PreviewPanel`（全幅渲染 + viewport 缩放）。
- `source`：全幅 `CodeEditorPanel`（Monaco DSL 编辑，实时双向）。
- `split`：react-resizable-panels 横向两栏 = 左 `CodeEditorPanel` / 右 `PreviewPanel`，可拖默认 50/50。

### 状态与持久
- `DrawShell` 持有 `viewMode`，独立 localStorage key `workbench.draw.viewMode`（挂载后 useEffect 读，避免 SSR 注水不一致；变更即写）。默认 `preview`。
- 切到 canvas 引擎时切换条不渲染；viewMode 状态保留（切回 code 引擎恢复上次模式）。

### 布局：AIChat 移到右侧
- `ResizableShell` 改为语义化 props：`main`（左主区）/ `chat`（右 AIChat）/ `chatCollapsed` / `onChatExpand`。折叠时主区 flex-1 + 右边缘 w-12 窄轨（PanelLeftOpen 镜像图标 + 竖排标题）。Panel 顺序：main 在前、chat 在后。
- `DrawShell` 把 `CanvasArea` 传 `main`、`RightPanel`(AIChat) 传 `chat`；`chatCollapsed`=`state.collapsed.left`（沿用旧键，语义现为 AIChat 折叠），`onChatExpand`=`toggleCollapsed('left')`。

### Split 自动收起 AIChat
- `useLayoutPersistence` 加 `setCollapsed(key, value)`（幂等设值，区别于 toggle）。
- `DrawShell` 用 ref `chatCollapsedBeforeSplit` 记进入 Split 前的 `collapsed.left`；effect 监听 viewMode：
  - 进入 split：存当前值到 ref；`setCollapsed('left', true)`。
  - 离开 split：`setCollapsed('left', ref.current)`（恢复进入前）。
- 仅 code 引擎下 split 生效；canvas 引擎 viewMode 不起作用，不触发收起。

### 切换条 UI（CanvasArea）
- 顶 14h 工具条 `ml-auto` 组：code 引擎时插入三态分段条（沿用 DocCanvas 视觉：圆角 border 包裹、激活态深底白字、Pen/FileCode2/Columns2 图标），其后跟缩放控件。
- 缩放控件仅 `preview` / `split` 显示（source 模式隐藏，无渲染对象可缩放）。
- 主区渲染分发：
  - canvas 引擎：原 Canvas（忽略 viewMode）。
  - code 引擎：`preview`→PreviewPanel；`source`→CodeEditorPanel；`split`→ResizablePanels(CodeEditorPanel | PreviewPanel)。

### 浮窗收口（canvas 专用 + 只读）
- `CodeEditorPanel` 加 `readOnly?: boolean`（透传 Monaco `options.readOnly`）。
- `FloatingSourcePanel` 改只读：Monaco readOnly，"Live" 徽标→"Read-only"，去掉编辑写回（保留 Copy）。
- `DrawShell`：`onSourceClick` 仅 canvas 引擎传入（→ code 引擎顶栏无 Source 按钮）；`FloatingSourcePanel` 仅 `sourceOpen && adapter.kind==='canvas'` 渲染。

### i18n（en/zh 各加）
- `workbench.draw.view.preview` = Preview / 预览
- `workbench.draw.view.source` = Source / 源码
- `workbench.draw.view.split` = Split / 分屏
- `workbench.draw.view.label` = View mode / 视图模式
- `workbench.draw.source.readonly` = Read-only / 只读

## 实施切片
1. i18n keys（en+zh）。
2. CodeEditorPanel readOnly + useLayoutPersistence setCollapsed。
3. ResizableShell 语义化 props + 右侧折叠轨。
4. CanvasArea 三态条 + 主区分发 + Split。
5. FloatingSourcePanel 只读化。
6. DrawShell 串起来（viewMode 状态/持久、左右交换、Split 自动收起、Source 按钮按引擎条件）。
7. tsc + 构建 + 部署 + puppeteer 验证。

## 兼容性 / 回滚
- 纯前端；回滚 = revert 本任务 commit。
- localStorage 旧 `drawV3LayoutV1` 结构不变（只多用 setCollapsed 写同字段）；新增独立 `workbench.draw.viewMode` 键，旧用户无此键走默认 preview。

## 验证方案
- `tsc --noEmit` 0 error。
- frontend rebuild + `up -d --no-deps frontend`（不碰后端/DB）。
- puppeteer 真实 live：code 引擎切 Preview/Source/Split、Split 自动收起 AIChat 并退出恢复、viewMode 刷新保持、AIChat 在右侧可折叠、canvas 引擎无切换条且 Source 浮窗只读；0 console error。
