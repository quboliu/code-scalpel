# 方案设计

## 最终方案：移除侧边栏，改为浮动面板 + 工具栏整合

### 1. 删除左侧固定侧边栏

完全移除 `GraphStatsSidebar` 作为固定侧边栏的展示方式。

### 2. 统计信息 → 头部 Badge（已有）

头部 header 已展示 totalNodes/totalEdges/visibleNodes/visibleEdges，无需额外展示。

### 3. 操作说明 → 工具栏帮助按钮 Tooltip

在工具栏增加一个 `?` 帮助按钮，hover/click 时以 Popover 显示操作说明。

### 4. Insights → 工具栏按钮触发右侧滑出面板

在工具栏增加一个 "Insights" 按钮，点击后从右侧滑出一个面板，包含：
- 总结统计
- 7 个 Insight 区块（可折叠手风琴）

与已有的 NodeDetailPanel 共用右侧空间（互斥显示）。

### 5. 节点/边列表 → 移除

已有 Catalog 页面提供完整实体目录，此处不再需要列表。分布统计整合到 Insights 面板。

### 变更文件

| 文件 | 变更 |
|------|------|
| `graph/page.tsx` | 移除 GraphStatsSidebar 引用，增加 Insights 按钮 |
| `graph/_components/GraphStatsSidebar.tsx` | 重写为 `GraphInsightsPanel.tsx`（右侧滑出面板） |
| `graph/_components/GraphToolbar.tsx` | 增加帮助按钮和 Insights 按钮 |

### 回滚方案

Git revert 即可。
