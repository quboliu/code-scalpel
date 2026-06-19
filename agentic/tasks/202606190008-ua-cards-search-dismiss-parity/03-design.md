# 设计方案

## 候选方案

### 方案 A：在 `CardsGraphView` 监听全局点击

缺点：搜索 dropdown 的关闭逻辑会散落到父组件，和 UA 源码相反，也会增加父组件职责。

### 方案 B：在 `CardsSearchBar` 内实现外部点击关闭

优点：和 UA 源码一致；组件自包含；桌面和移动复用同一行为。

## 最终方案

采用方案 B。

## 变更点

- `CardsSearchBar.tsx`
  - 增加 `useRef<HTMLDivElement>(null)`。
  - 根容器绑定 `ref`。
  - 增加 `useEffect` 注册 document `mousedown`。
  - 如果 `containerRef.current.contains(event.target)` 为 false，则 `setOpen(false)`。
- `ua-cards-search-keyboard-navigation.test.tsx`
  - 增加外部点击关闭测试。
  - 增加内部点击不关闭测试。

## 兼容性

- 不改变 `CardsSearchBar` props。
- 不改变搜索结果结构。
- 不改变现有 keyboard shortcut registry。

## 回滚方案

回滚本任务 commit 后，搜索 dropdown 不再响应外部点击关闭，但其他搜索能力不受影响。

## 验证方案

- 跑 `npm run test -- ua-cards-search-keyboard-navigation.test.tsx`。
- 跑 `npx tsc --noEmit`。
- 跑 `npm run build`。
- 部署 3000。
- 真实页面验证：输入搜索词出现 dropdown，点击画布后 dropdown 关闭，console error 为 0。
