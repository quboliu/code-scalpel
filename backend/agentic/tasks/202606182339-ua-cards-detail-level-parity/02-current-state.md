# 现状分析

## UA 参考实现

参考源码：

```text
reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/App.tsx
reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/GraphView.tsx
reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/store.ts
```

UA 行为：

- `detailLevel = file | class`。
- `file` 只显示文件级架构节点。
- `class` 展开 class 节点。
- `showFunctionsInClassView` 再决定是否显示 function 节点。
- detail 改变时会清布局缓存。

## 当前 Cards 实现

- `CardsHeader.tsx` 有：

```tsx
<button type="button" className={styles.headerButton} onClick={onFitView}>
  <SlidersHorizontal />
  {locale.common.detail}: {locale.common.medium}
</button>
```

- 该按钮文字是 detail，但行为是 fit view。
- 真正影响可见节点的是 `filters.nodeKinds`。
- Header 另有 package/file/symbol 三个独立 filter 按钮。
- Mobile Drawer 已独立为 `CardsMobileControls`，可加入同一 detail 控制。

## 关键路径

1. `useCardsFilters` 管理 `filters.nodeKinds`。
2. `isNodeAllowedByFilters` 根据 `filters.nodeKinds[node.data.kind]` 决定节点是否显示。
3. package 详情还有一层 `isNodeVisibleInPackageDetail`，默认只有被展开文件里的 symbol 可见。
4. `buildVisibleEdges` 再基于可见节点生成可见边，并会把未展开文件里的 symbol 关系投影回 file。

## 问题

- Header 文案与行为不一致。
- 没有 UA 式粒度预设。
- 用户想切换层级必须逐个点节点类型按钮。
- 初版三档验证暴露出真实问题：Cards 的 overview / layer overview 切片并没有 file / symbol 节点，package detail 切片也没有 package 节点；如果做 `package | file | symbol` 三档，进入 package 后 `package` 会过滤成空图。
- 初版只更新 `filters.nodeKinds` 时，symbol 层级仍被 package detail 的展开保护压住，按钮状态与拓扑状态脱节。

## 结论

最干净的实现是采用 UA 原生思路的两档：File / Symbol。File 作为默认文件级架构视图；Symbol 在 package 详情内把当前包的可渲染符号纳入同一套有效展开集，避免按钮和拓扑脱节。
