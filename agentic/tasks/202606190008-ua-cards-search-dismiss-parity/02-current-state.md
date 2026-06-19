# 现状分析

## UA 参考实现

参考文件：

```text
reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/SearchBar.tsx
```

UA 行为：

- `containerRef` 包住整个搜索组件。
- `document.addEventListener("mousedown", handleClickOutside)`。
- 如果点击目标不在容器内，执行 `setDropdownOpen(false)`。
- Escape 也会关闭 dropdown 并 blur input。

## Cards 当前实现

参考文件：

```text
web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSearchBar.tsx
web/app/src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx
```

当前已有能力：

- ArrowDown / ArrowUp 移动 active result。
- Enter reveal active result 并关闭 dropdown。
- Escape 关闭 dropdown 且阻止冒泡到外层快捷键。
- 鼠标 hover 同步 active result。
- 结果按钮 `onMouseDown(event.preventDefault())`，避免 input blur 干扰 click。

缺口：

- 没有外部点击关闭逻辑。
- 因为 search row 常驻在画布上方，dropdown 在点击地图后仍可停留，和 UA 原生体验不一致。

## 结论

直接在 `CardsSearchBar` 内增加 container ref 和 document mousedown 监听即可；这是组件自包含行为，不需要改全局快捷键或搜索状态 hook。
