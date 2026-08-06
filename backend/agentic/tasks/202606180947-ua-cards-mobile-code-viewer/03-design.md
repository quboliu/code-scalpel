# 设计方案

## 最终方案

- 复用上一切片新增的 `isMobile` 状态。
- 计算：
  - `showCodeViewerDock = codeViewerSelection && !codeViewerExpanded && !isMobile`
  - `showCodeViewerModal = codeViewerSelection && (codeViewerExpanded || isMobile)`
- 移动端 modal 关闭时调用 `closeCodeViewer`，桌面 expanded modal 关闭时保持原有 `collapseCodeViewer`。
- 增加移动端作用域 CSS：
  - `.mobileRoot .codeViewerBackdrop` 使用更小 padding。
  - `.mobileRoot .codeViewerModal` 占满可用视口。

## 兼容性

- 桌面端不改变默认 dock 行为。
- 移动端只改变 presentation，不改变 `CardsCodeViewer` 内部能力。

## 验证方案

- `npx tsc --noEmit`
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`
- `npm run build`
- 部署到 3000。
- `frontend-verify` 在移动端 viewport 进入 Cards 视图，通过文件面板打开源码，确认 modal 存在且 dock 不存在。
