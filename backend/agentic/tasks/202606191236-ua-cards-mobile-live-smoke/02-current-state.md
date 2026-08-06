# 02 现状分析

## 1. 当前实现位置

- `scripts/verify-ua-cards-parity.cjs`
  - 桌面 Cards live smoke。
- `CardsMobileDashboardShell.tsx`
  - 移动端 top bar、pane、bottom nav、drawer。
- `CardsMobileControls.tsx`
  - 移动端抽屉里的 persona、view mode、filter、export、path、language、help、theme 控制。

## 2. 当前脚本假设

当前 smoke 固定查找桌面控件：

- `ua-cards-mode-structural/domain/knowledge`
- `ua-cards-sidebar-tab-files`
- `ua-cards-filter-button`

这些控件在移动端并非同一位置，部分只存在于抽屉内，部分由 mobile test id 标识。

## 3. 移动端已有可用 test id

- `ua-cards-mobile-main`
- `ua-cards-mobile-bottom-nav`
- `ua-cards-mobile-tab-graph/info/files`
- `ua-cards-mobile-pane-graph/info/files`
- `ua-cards-mobile-menu`
- `ua-cards-mobile-search`
- `ua-cards-mobile-drawer`
- `ua-cards-mobile-controls`
- `ua-cards-mobile-mode-knowledge`
- `ua-cards-mobile-path-button`

## 4. 关键缺口

- 脚本没有 viewport 分支。
- 移动端搜索、tab、drawer、Knowledge 模式、Path Finder 没有真实部署门禁。
- 当前 live smoke 输出无法区分 desktop/mobile profile。

## 5. 结论

不需要改产品 UI。应扩展 live smoke，使 `CS_VIEWPORT` 小于移动断点时走移动端检查，同时保留桌面检查路径。
