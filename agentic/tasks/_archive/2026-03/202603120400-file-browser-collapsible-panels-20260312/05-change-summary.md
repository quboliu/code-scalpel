# 修改说明

## 改了什么

### 文件树折叠（`files/page.tsx`）

- 新增 `treeCollapsed` 状态
- 展开时：grid `[300px_1fr]`，完整文件树
- 折叠时：grid `[40px_1fr]`，窄条显示竖排标题和展开按钮
- CardHeader 右侧增加 `PanelLeftClose` 折叠按钮
- 折叠态显示 `PanelLeftOpen` 展开按钮 + 竖排文字
- `transition-all duration-200` 实现平滑过渡

### 图谱/表格折叠（AnalysisView）

- 新增 `graphCollapsed` 和 `tableCollapsed` 状态
- 图谱区增加标题栏（GitBranch 图标 + "图谱" 文字 + 折叠按钮）
- 表格区的 tab 栏整合折叠按钮
- 折叠逻辑：展开一侧时自动取消另一侧的折叠
- 分隔条仅在两侧都展开时显示
- 图谱折叠：高度 32px，表格 `calc(100% - 32px)`
- 表格折叠：高度 32px，图谱 `calc(100% - 32px)`

### 新增图标引用

- `ChevronUp`、`PanelLeftClose`、`PanelLeftOpen`（lucide-react）

## 为什么这么改

- 分析模式下屏幕空间紧张，用户需要灵活分配空间
- 文件树选完文件后可折叠，全屏聚焦代码或分析
- 纯看表格时可折叠图谱，纯看图谱时可折叠表格

## 接口变更

无。

## 回滚预案

移除折叠状态和相关 UI 条件渲染即可恢复。

## 已知限制

- 折叠状态不持久化（刷新恢复默认展开）
- 分隔条不支持触摸拖拽（延续已有限制）
