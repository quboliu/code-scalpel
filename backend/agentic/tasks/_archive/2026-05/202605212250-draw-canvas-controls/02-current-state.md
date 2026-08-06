# 02 现状分析

## 文档信息

- Task ID: 202605212250-draw-canvas-controls
- 需求标题: Draw 模块无效按钮修复与画布缩放优化
- 日期: 2026-05-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/draw/page.tsx`
- 页面壳: `web/app/src/app/(dashboard)/draw/DrawShell.tsx`
- 顶部工具条: `web/app/src/app/(dashboard)/draw/components/layout/TopToolbar.tsx`
- 右侧画布区: `web/app/src/app/(dashboard)/draw/components/layout/CanvasArea.tsx`
- SVG 预览: `web/app/src/app/(dashboard)/draw/components/PreviewPanel.tsx`
- Canvas 型引擎: `components/canvas/ExcalidrawCanvas.tsx`、`components/canvas/DrawIoCanvas.tsx`
- 导出/另存为: `components/ExportMenu.tsx`、`components/SaveAsDialog.tsx`
- 本地项目: `hooks/useDrawProject.ts`、`lib/persistence.ts`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `DrawShell.tsx` | 组合工具条、AI 面板、画布区与 source 浮窗 | 是 |
| `TopToolbar.tsx` | 顶部按钮渲染与主题切换 | 是 |
| `CanvasArea.tsx` | 引擎切换、模板库、局部缩放、导出、预览挂载 | 是 |
| `PreviewPanel.tsx` | 代码型引擎 SVG 渲染与预览布局 | 是 |
| `ExportMenu.tsx` | 导出菜单与另存为图集 | 是 |
| `useDrawProject.ts` | 本地项目自动保存，但缺少手动保存动作 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
/draw
  -> DrawShell
  -> useEngine 持有 engine/source
  -> TopToolbar / ResizableShell / CanvasArea
  -> CanvasArea 根据 adapter.kind 渲染 PreviewPanel 或 CanvasComponent
```

### 2.2 按钮链路

```text
TopToolbar
  -> Source: DrawShell 传入 setSourceOpen，可用
  -> Theme: TopToolbar 内部循环 light/dark/system，可用
  -> 我的图集: Link 到 /diagram-sets，可用
  -> Export: DrawShell 未传 onExportClick，点击无业务效果
  -> Save: DrawShell 仅传 canSave，未传 onSaveClick；无项目时还被 disabled
  -> Version History: DrawShell 未传 onVersionHistoryClick，点击无业务效果
  -> 菜单 / 标题编辑: DrawShell 未传回调，点击无业务效果
```

### 2.3 画布链路

```text
代码型引擎 source
  -> adapter.renderClient 或 /api/draw/render
  -> PreviewPanel 存 SVG 字符串
  -> 外层 overflow-auto + 内层百分比 width/height 实现缩放

Canvas 型引擎 source
  -> adapter.deserialize
  -> ExcalidrawCanvas 或 DrawIoCanvas
  -> 使用引擎自身画布交互
```

## 3. 当前实现机制

### 3.1 功能行为

- `CanvasArea` 内部已经有一个 `ExportMenu`，可打开 SVG/PNG/PDF/另存为图集菜单。
- 顶部工具条也显示 `Export`，但没有接入 `ExportMenu`。
- `SaveAsDialog` 能调用 `createDiagramSet` 保存图集，但只藏在 `ExportMenu` 下。
- `useDrawProject` 有自动保存，但只在已有 `activeId` 时生效，且没有公开手动保存接口。
- `PreviewPanel` 的缩放是改变内层容器百分比，主要依赖滚动条移动视口；没有鼠标拖拽平移、滚轮缩放、适应视图。

### 3.2 关键逻辑

- `TopToolbar.ToolbarButton` 即使未传 `onClick`，也仍渲染为可点击按钮，导致无反馈。
- `PreviewPanel` 对 SVG 做 `normalizeSvg`，然后通过 `dangerouslySetInnerHTML` 注入。
- `CanvasArea` 对 Canvas 型引擎不展示缩放按钮，只展示“画布内缩放”提示。

### 3.3 已有保护/约束

- `/draw?engine=` 已通过页面和 middleware 处理为 404。
- Canvas 型引擎已有 source 与画布双向同步防环路。
- ExportMenu 已有 busy 与 error 状态。

## 4. 已知问题

- 顶部 `Export` 静默无响应。
- 顶部 `Version History` 静默无响应。
- 顶部菜单按钮静默无响应。
- 标题与编辑标题入口未传回调，部分场景没有渲染编辑图标，但标题按钮仍可能无响应。
- 顶部 `Save` 没有实际保存动作；无本地项目时被禁用，用户无法从主工具条直接保存当前图。
- 代码型引擎预览没有自由平移视口，缩放只能通过按钮改变百分比再用滚动条移动。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Draw shell 与 toolbar。
- 代码型引擎 SVG 预览。
- 导出菜单、另存为图集、本地项目保存。

### 5.2 相关接口

- `/diagrams` 创建图集接口由 `createDiagramSet` 使用，本任务不改接口。

### 5.3 相关配置

- 无相关配置。

### 5.4 相关表结构 / 存储结构

- 远端 diagram sets 结构不变。
- 本地 IndexedDB `draw-v2` 结构不变。

## 6. 上下游影响

### 6.1 上游依赖

- React state 与浏览器 pointer/wheel 事件。
- 现有引擎 adapter 的 SVG 导出能力。

### 6.2 下游影响

- `/draw` 用户操作路径。
- 图集保存入口。
- 本地项目保存/历史记录。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 顶部多个按钮只展示未接线；SVG 预览没有完整视口控制。
- 后续设计重点: 复用既有能力接线有效按钮；对未完整实现入口避免静默无响应；为 `PreviewPanel` 增加视口状态与指针/滚轮交互。
