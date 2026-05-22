# 05 交付总结与闭环

## 文档信息

- Task ID: 202605212250-draw-canvas-controls
- 需求标题: Draw 模块无效按钮修复与画布缩放优化
- 日期: 2026-05-21
- 负责人: Codex

## 1. 变更说明

### 1.1 改了什么

- 修复 `/draw` 顶部工具条无效按钮问题：
  - `Export` 接入既有 `ExportMenu`。
  - `Save` 接入本地项目手动保存；没有 active project 时打开“另存为图集”。
  - 菜单、标题编辑、版本历史等未接入实际能力的入口改为条件渲染，未传回调时不显示可点击按钮。
- 优化代码型引擎预览画布：
  - 新增视口状态 `scale/x/y`。
  - 支持工具条放大、缩小、适应画布、重置。
  - 支持拖拽平移、普通滚轮平移、`Ctrl/Meta + Wheel` 按鼠标位置缩放、双击适应视图。
- 增加本地项目 `saveNow` 能力，供顶部 Save 显式触发。

### 1.2 为什么这么改

现有 Draw 模块已有导出、另存为图集、本地项目自动保存等能力，但顶部工具条没有把这些能力接起来，导致用户点击后无反馈。画布预览原本只是按百分比放大容器再通过滚动条移动，不符合用户对自由调整画布的预期。本方案复用已有能力并在预览层增加轻量视口控制，避免引入新依赖或扩大后端范围。

### 1.3 改动文件

- `web/app/src/app/(dashboard)/draw/DrawShell.tsx`
- `web/app/src/app/(dashboard)/draw/components/ExportMenu.tsx`
- `web/app/src/app/(dashboard)/draw/components/PreviewPanel.tsx`
- `web/app/src/app/(dashboard)/draw/components/layout/CanvasArea.tsx`
- `web/app/src/app/(dashboard)/draw/components/layout/TopToolbar.tsx`
- `web/app/src/app/(dashboard)/draw/hooks/useDrawProject.ts`
- `docs/change/202605212250-draw-canvas-controls/*`

### 1.4 配置/接口/数据变更

- 配置变更: 无。
- 接口变更: 无。
- 数据结构变更: 无。
- 部署脚本变更: 无。

### 1.5 回滚预案

如后续浏览器验证发现 `/draw` 预览或工具条异常，回退上述 6 个前端源码文件即可。没有数据库或配置迁移，回滚不会影响已有图集数据。

### 1.6 已知限制

- 未做浏览器症状级验证。
- 未做 `next build` / `vitest`，因为本地无依赖且不得安装。
- Canvas 型引擎继续使用 Excalidraw/Draw.io 自带画布交互，本任务不包裹其内部编辑器做二次缩放。

## 2. 闭环验收

| 验收项 | 是否完成 | 证据 |
| --- | --- | --- |
| 摸排无效按钮 | ✅ 完成 | `02-current-state.md` 已列出顶部无效入口 |
| 修复无效按钮 | ✅ 完成 | `TopToolbar` 条件渲染；`DrawShell` 接线 Export/Save |
| 优化画布缩放和平移 | ✅ 代码完成 | `PreviewPanel` 新增视口、wheel、pointer、fit/reset 逻辑 |
| 不触碰 3000/3002 与后台服务 | ✅ 完成 | 实施阶段未访问、驱动或操作后台服务 |
| 症状级验证 | ⚠️ 未完成 | 受用户约束，等待独立测试环境 |

## 3. 验证证据

- `git diff --check` 通过。
- `git diff --stat` 显示仅 `/draw` 前端代码和本任务文档变更。
- `web/app/node_modules` 已恢复为不存在，未保留误安装依赖产物。

## 4. 遗留问题

- 需要在独立、不影响其他任务的前端服务上补做真实浏览器验证：
  - 点击顶部 Export 是否打开导出菜单。
  - 点击 Save 是否打开另存为或保存 active project。
  - Mermaid/Graphviz/D2/PlantUML/Markmap 预览是否可拖拽、滚轮平移、`Ctrl/Meta + Wheel` 缩放。

## 5. 上线建议

当前结论：代码已就绪并已部署到空闲端口 `3004` 供审阅；在补齐浏览器交互级验证前不建议直接发布。用户要求部署到 `3001` 审阅时，检查发现本地缺少前端依赖且 `3001` 已被占用，因此未擅自安装依赖或覆盖现有服务。随后用户授权安装依赖并要求找空闲端口，最终在不停止任何已有服务的前提下使用 `3004`。

## 6. 后续待办

- 补充独立环境 smoke 脚本，覆盖工具条按钮和预览画布交互。
- 如确需版本历史入口，单独设计并实现历史记录抽屉，而不是保留空按钮。
