# 方案设计

## 方案

### 1. 文件树折叠

- 新增状态 `treeCollapsed: boolean`，默认 `false`
- 展开时：grid 为 `[300px_1fr]`，显示完整文件树
- 折叠时：grid 为 `[40px_1fr]`，文件树变为窄条，仅显示展开按钮图标
- 折叠按钮放在 CardHeader 右上角
- CSS transition 实现宽度过渡动画

### 2. 图谱/表格区折叠

- 新增状态 `graphCollapsed: boolean` 和 `tableCollapsed: boolean`
- 图谱折叠时：图谱区仅显示一行标题栏（~32px），表格区占满剩余空间
- 表格折叠时：表格区仅显示一行标题栏（~32px），图谱区占满剩余空间
- 不允许同时折叠（无意义）
- 折叠/展开按钮集成在分隔条或区域标题栏中
- 使用 `ChevronUp` / `ChevronDown` 图标表示折叠方向

### 3. 过渡动画

- 使用 `transition-all duration-200` 实现平滑过渡
- 文件树折叠时 overflow-hidden 避免内容溢出

## 变更点清单

- `FileBrowserPage`: 新增 `treeCollapsed` 状态，grid 列宽动态
- `AnalysisView`: 新增 `graphCollapsed`/`tableCollapsed` 状态，高度动态
- 新增 `PanelFold` / `PanelExpand` lucide 图标引用

## 回滚方案

删除折叠状态和相关 UI 元素即可恢复。
