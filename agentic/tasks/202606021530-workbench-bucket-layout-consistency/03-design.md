# 方案设计

## 候选方案

### 方案 A（采用）：把 `doc` 段纳入 `isFullWidthPath`，并把 DocWorkbenchShell 改成填充策略

- 在 `immersive-mode.tsx` 的 `isFullWidthPath()` 增加 `segments.includes('doc')`，使 `/workbench/doc` 与 `/workbench/draw` 共用同一"全宽 immersive main"（`flex flex-1 flex-col overflow-hidden px-2 pb-2`）。
- DocWorkbenchShell 根节点由 `h-[calc(100vh-3.5rem)]` 改为 `flex h-full min-h-0 flex-1`，对齐 DrawShell 的填充策略，正确撑满 `<main>` 而非对视口硬编码。
- doc/page 的 loading / empty 态同样改用 `h-full min-h-0 flex-1` 填充。

优点：精准命中根因；doc 与 draw 用同一 main，box 必然一致；改动面小、语义清晰。
缺点：doc 主区从 1440 限宽居中改为全宽——属对齐预期，非退化。

### 方案 B（否决）：把整个 `workbench` 段纳入

会一并改到欢迎页（`page.tsx`，依赖默认 main 的 `overflow-auto` 滚动 + `max-w-4xl` 居中）。欢迎页内容较高时全宽 immersive main 的 `overflow-hidden` 会裁切，属退化。否决。

### 方案 C（否决）：只在 DocWorkbenchShell 内部调高度 / 加 max-width 抵消

MyBucket 是 DocWorkbenchShell 的兄弟节点、由父级 dashboard main 定位，shell 内部任何改动都无法移动 MyBucket。技术上不可行。

## 最终方案

采用方案 A。

## 实施切片（单一垂直切片）

1. `immersive-mode.tsx`：`isFullWidthPath` 增加 `doc`（与 `draw` 并列），补中文注释说明动机。
2. `DocWorkbenchShell.tsx`：根 div `h-[calc(100vh-3.5rem)]` → `flex h-full min-h-0 flex-1`。
3. `doc/page.tsx`：loading / empty 两个状态 div 的 `h-[calc(100vh-3.5rem)]` → `h-full min-h-0 flex-1`。

## 兼容性

- draw / 欢迎页 / code 行为不变（只新增 doc 命中）。
- doc 顶栏 / DocCanvas / DocAiRail / 发布 / 文档切换 / 版本抽屉的 DOM 结构与 props 未变，功能不受影响；内部用 `min-w-0 flex-1` 防溢出已有。

## 回滚

三处改动均为单行/单块 class 替换，`git revert` 即可。

## 验证方案

- 只读 puppeteer 量 doc / draw 下 MyBucket 的 x / 高度差归零、doc 无横向溢出。
- 本机无法 build；fix 后症状级验证由主 agent 构建部署后执行。
