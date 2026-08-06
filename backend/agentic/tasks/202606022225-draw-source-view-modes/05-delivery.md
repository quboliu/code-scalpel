# 05 交付总结与闭环

task: 202606022225-draw-source-view-modes

## 变更说明
把 `/workbench/draw` 的「Source of Truth（DSL 源码）」从右下角浮窗，重做成对齐 `/workbench/doc` 的画布内三态切换条；并把 AIChat 从左移到右，对齐 doc 的「画布主区 + 右侧 AI rail」。

### 改动文件
- `i18n.tsx`：新增 `workbench.draw.view.{label,preview,source,split}` + `workbench.draw.source.readonly`（en/zh）。
- `CodeEditorPanel.tsx`：加 `readOnly` / `showHeader` prop。
- `useLayoutPersistence.ts`：加 `setCollapsed(key,value)` 幂等设值。
- `ResizableShell.tsx`：两栏改 左 Canvas(72%) / 右 AIChat(28%)；折叠轨移到右边缘（PanelRightOpen + 竖排标题）。
- `CanvasArea.tsx`：新增 `DrawViewMode='preview'|'source'|'split'`；code 引擎顶栏右侧加三态分段条；主区按模式分发（preview→PreviewPanel / source→全幅 Monaco / split→react-resizable-panels 左源码右渲染 50/50 可拖）；缩放控件仅 preview/split 显示；工具栏左组（引擎/模板库）可横滚、右组（三态条+缩放）shrink-0 防裁切。
- `FloatingSourcePanel.tsx`：canvas 引擎专用、改只读（Read-only 徽标 + Copy，去写回）。
- `AIChat.tsx`：折叠图标 PanelLeftClose→PanelRightClose（现处右侧）。
- `DrawShell.tsx`：viewMode 状态 + `workbench.draw.viewMode` localStorage 全局记忆；ResizableShell 左右交换（main=Canvas / chat=AIChat）；Split 自动收起 AIChat（ref 快照进入前状态、退出恢复）；顶栏 Source 按钮仅 canvas 引擎显示；FloatingSourcePanel 仅 canvas + sourceOpen 渲染。

## 设计共识（grill 落定）
三态 Preview/Source/Split；仅 code 引擎显示切换条（canvas 无）；旧浮窗+顶栏 Source 按钮 code 引擎移除、canvas 保留改只读；AIChat 移右；Split 自动收起 AIChat 并在退出时恢复；默认 Preview + localStorage 全局记忆；编辑实时双向 + Split 可拖 50/50。

## 闭环验收
- ✅ next build 类型检查 0 error；frontend rebuild + recreate（不碰后端/DB）。
- ✅ puppeteer 真实 live 全绿（见 04）：三态切换/Split 自动收起与恢复/viewMode 持久/AIChat 在右/canvas 无切换条且浮窗只读/0 console error。
- ✅ Monaco「headless 假阴性」按调试纪律取证排除（CDN 可达+无 CSP+重载实渲染 monaco:true+截图 Loading 态），确认真实浏览器正常。

## 状态
**已闭环上线。** 刷新 http://192.168.67.3:3000/workbench/draw 即用：code 引擎画布右上三态切换条；AIChat 在右、Split 时自动收起。
