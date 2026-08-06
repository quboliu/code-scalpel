# 03 方案设计

## 最终方案

- 在 `CardsFilesPanel.tsx` 内实现轻量文件树：
  - `normalizeFilePath`
  - `buildCardsFileTree`
  - `FileTreeRow`
- `FilesPanel` 维护 `expanded` set。
- `FilesPanel` props 从 `onPick(nodeId)` 升级为：
  - `onReveal(nodeId)`
  - `onOpenCode(selection)`
- 单击 file：
  - 调用 `onReveal(file.nodeId)`。
- 双击 file：
  - 调用 `onReveal(file.nodeId)`。
  - 从 `model.nodeToSelection` 取 selection；若 selection.kind 为 `file`，调用 `onOpenCode(selection)`。
- `CardsSidebar`：
  - Files tab 单击后切回 Info。
  - 双击后同样切回 Info，并打开 Code Viewer。
- CSS 增加树行、folder/file icon、缩进、meta、空态样式。

## 兼容性

- 原有 `data-testid="ua-cards-sidebar-files-panel"` 保留。
- 文件点击 reveal 行为保留。
- Code Viewer dock 使用现有组件，不新增独立状态。

## 验证方案

- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 3000 frontend。
- 真实浏览器：
  - 打开 Files tab。
  - 统计 folder row / file row 数量。
  - 点击 folder 展开。
  - 双击第一个 file row。
  - 验证 `ua-cards-code-viewer` 出现。
  - Console errors 为 `0`。
