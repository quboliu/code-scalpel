# 需求分析

## 背景

Cards 搜索已经具备 `/` 聚焦、ArrowUp / ArrowDown 移动焦点、Enter reveal、Escape 关闭 dropdown 的基础能力。但 UA 原生 `SearchBar` 还会在点击搜索框外部时关闭 dropdown，本地当前缺少这一层 dismiss 行为，搜索结果容易悬停在画布上。

## 目标

- 对齐 UA 搜索框的外部点击关闭行为。
- 点击搜索组件内部不关闭 dropdown。
- 继续保留键盘导航、鼠标 hover、结果点击 reveal、复制上下文等现有能力。
- 桌面和移动搜索槽复用同一行为。

## 非目标

- 不重写搜索排序和结果生成。
- 不改变 fuzzy / semantic 模式。
- 不新增后端接口。

## 用户故事

- 作为读图用户，我在搜索后点击画布或侧栏空白处，搜索结果应自然收起，不遮挡地图。
- 作为键盘用户，我仍然可以用 Arrow / Enter / Escape 操作搜索，不受外部点击逻辑影响。

## 输入输出

- 输入：document 上的 `mousedown` 事件。
- 输出：当事件目标不在 SearchBar 容器内时调用 `setOpen(false)`。

## 影响范围

- `CardsSearchBar.tsx`。
- `ua-cards-search-keyboard-navigation.test.tsx`。
- 真实前端验证。

## 约束

- 只能关闭 dropdown，不清空查询。
- 不能让点击搜索结果按钮前的 `mousedown` 提前关闭并吞掉 click。
- 监听器必须在组件卸载时清理。

## 验收

- 搜索 dropdown 打开时，点击组件外部后 dropdown 关闭。
- 点击组件内部或 hover 结果时 dropdown 保持打开。
- Arrow / Enter / Escape 既有测试仍通过。
- 3000 部署后真实页面验证 console error 为 0。
