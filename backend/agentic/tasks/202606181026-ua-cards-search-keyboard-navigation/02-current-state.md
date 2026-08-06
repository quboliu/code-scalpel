# 现状分析

## 当前本地实现

`CardsSearchBar.tsx` 当前能力：

- 输入时调用 `setQuery` 并打开 dropdown。
- focus 时打开 dropdown。
- 点击 Fuzzy / Semantic 按钮切换搜索模式。
- 有结果时渲染 dropdown。
- 鼠标点击结果时调用 `onReveal(result)`。
- 清空按钮只清空 query。

当前缺口：

- 没有 active result index。
- 没有 `ArrowDown / ArrowUp / Enter / Escape` 的输入级键盘处理。
- 没有 `aria-activedescendant` / `role=listbox` 这类基本可访问性标记。
- hover 样式和键盘焦点没有统一。

## UA 对照

UA 原生 `SearchBar.tsx`：

- 支持 Escape 全局关闭 dropdown 并 blur input。
- 支持外部点击关闭 dropdown。
- 支持点击结果导航。
- 没有上下键/Enter 结果导航。

## 影响上下游

- 上游：`CardsGraphView` 继续负责提供 `results` 和 `onReveal`。
- 下游：`onReveal` 会进入对应 layer/package/file/symbol 并关闭搜索，不需要改导航逻辑。

## 约束

- 本轮只增强搜索组件内部状态，不把键盘焦点状态外提。
- 样式应复用现有 dropdown 样式，不引入新的视觉体系。
