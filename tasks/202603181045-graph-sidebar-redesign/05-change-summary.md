# 修改说明

## 改了什么

移除图谱页面左侧固定侧边栏，改为工具栏按钮触发的右侧滑出面板。

## 为什么这么改

左侧侧边栏内容过多（统计 + 分布 + 列表 + 7 个 Insight 区块），形成 2000px+ 高度的长条，视觉上很丑且挤占画布空间。

## 改动文件

| 文件 | 说明 |
|------|------|
| `graph/page.tsx` | 移除固定侧边栏，改为条件右侧覆盖面板；增加 `insightsPanelOpen` 状态 |
| `graph/_components/GraphToolbar.tsx` | 新增 Insights 按钮 + 帮助按钮（操作说明 Popover） |
| `graph/_components/GraphStatsSidebar.tsx` | 从固定左侧 aside 重写为右侧滑出面板，增加 `onClose` prop，内容分为手风琴区块 |

## 具体改动

1. **移除固定侧边栏**：不再占据 280px 固定宽度
2. **画布全宽**：图谱 G6 画布现在占据面板的完整宽度
3. **Insights 按钮**：工具栏右侧新增 `Insights` 按钮，toggle 控制右侧面板
4. **帮助按钮**：工具栏最右侧新增 `?` 按钮，点击显示操作说明 Popover
5. **右侧面板**：320px 宽度，absolute 定位覆盖在画布上，带关闭按钮
6. **手风琴布局**：面板内分为"视图统计"和"语义洞察"两个可折叠区块
7. **互斥显示**：当 NodeDetailPanel 打开时，Insights 面板自动隐藏
8. **移除节点/边列表**：Catalog 页面已提供此功能

## 配置/接口变更

无。
