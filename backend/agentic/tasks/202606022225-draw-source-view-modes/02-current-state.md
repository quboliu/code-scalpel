# 02 现状分析

task: 202606022225-draw-source-view-modes

## 当前 draw 架构
- `DrawShell.tsx`：顶 `TopToolbar`（标题/保存/发布/Export/**Source 按钮**）+ `ResizableShell`（左 `RightPanel`=AIChat 28% / 右 `CanvasArea` 72%）+ `FloatingSourcePanel`（点 Source 按钮在右下角浮起，Monaco 实时双向编辑）。
- `source` 字符串是单一真相，由 `useEngine` 持有；AI / Monaco / Canvas 任一改都同步。
- 引擎分两类（`adapter.kind`）：
  - `code`（mermaid/d2/graphviz/plantuml/markmap）：source=DSL，`CanvasArea` 渲染 `PreviewPanel`（只读 SVG + viewport 缩放）。
  - `canvas`（excalidraw/drawio）：source=序列化 JSON/XML，`CanvasArea` 渲染交互式 `Canvas` 组件。

## 关键文件与职责
- `CanvasArea.tsx`：顶 14h 工具条（EngineSelector + DiagramLibrary + 缩放/Export）；主区按 `adapter.kind` 二选一渲染 Canvas / PreviewPanel；底 7h 状态提示。
- `ResizableShell.tsx`：react-resizable-panels 两栏；`leftCollapsed` 时左栏塌成 w-12 窄轨（PanelLeftOpen + 竖排 "AI Assistant"）。Panel id `draw-chat`(28)/`draw-canvas`(72)。
- `FloatingSourcePanel.tsx`：浮窗 Monaco，`onChange`→`setSource` 实时双向；头部 Pin + Copy + X + "Live" 徽标。
- `CodeEditorPanel.tsx`：Monaco 封装（dynamic ssr:false + preloadCodeEditor 预热），仅 value/language/onChange，无 readOnly。
- `TopToolbar.tsx`：右侧 toolbar button 仅在传入对应回调时渲染；`onSourceClick` 控制 Source 按钮显隐。
- `useLayoutPersistence.ts`：单 localStorage key `drawV3LayoutV1` 存 `collapsed{left,right,code}` + fullscreen + theme；只有 `toggleCollapsed`（无 setCollapsed）。
- `PreviewPanel.tsx`：renderer + viewport（scale/x/y）+ fit/reset。

## 调用链（Source 相关）
DrawShell.onSourceClick → setSourceOpen(true) → 渲染 FloatingSourcePanel → Monaco.onChange → setSource(useEngine) → CanvasArea PreviewPanel/Canvas 重渲染 + AIChat 拿到新 source。

## doc 侧参考（对标对象）
- `DocCanvas.tsx`：`CanvasViewMode = 'live'|'source'|'reading'`，右上 `VIEW_TABS` 分段条（Pen/FileCode2/Eye 图标 + 黑底激活态），内部受控/非受控 mode。
- doc 布局：画布主区 + 右侧 AI rail（`DocAiRail`），与本任务要把 AIChat 移到右侧一致。

## 已知影响上下游
- AIChat 左→右：`ResizableShell` left/right 交换 + 折叠轨改右边缘；`collapsed.left` 语义变为「AIChat 面板（现处右侧）折叠」。
- 移除 code 引擎的浮窗 Source 入口后，`sourceOpen`/`FloatingSourcePanel` 仅供 canvas 引擎。
- i18n 现有 `workbench.explorer.*` / `workbench.home.*` 扁平点号键（en ~810 / zh ~2015），新增 `workbench.draw.view.*` 同样式。
