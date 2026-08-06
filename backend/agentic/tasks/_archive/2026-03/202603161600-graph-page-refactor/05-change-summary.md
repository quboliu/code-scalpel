# 修改说明

## 改了什么
将 2,290 行的 Graph 页面单文件拆分为 9 个职责清晰的模块文件。

## 为什么这么改
单文件过大（2,290 行）导致可维护性差、代码导航困难、协作冲突风险高。拆分后每个文件职责单一，便于理解和维护。

## 改动了哪些文件

### 新增文件
- `graph/_lib/types.ts` — 类型定义、样式常量、工具函数
- `graph/_components/GraphToolbar.tsx` — 搜索栏、包过滤、深度滑块、重置按钮
- `graph/_components/GraphStatsSidebar.tsx` — 左侧栏（统计面板 + Insights 面板）
- `graph/_components/NodeDetailPanel.tsx` — 右侧栏（节点详情 + Drilldown）
- `graph/_components/EdgeDetailCard.tsx` — 浮动边详情卡片
- `graph/_components/GraphContextMenu.tsx` — 右键上下文菜单
- `graph/_components/GraphLegend.tsx` — 图例覆盖层
- `graph/_components/CFGModal.tsx` — CFG 弹窗 + CFGCanvas 组件

### 修改文件
- `graph/page.tsx` — 从 2,290 行精简至 404 行，仅保留状态管理、图引擎初始化和布局组装

## 配置/接口/数据变更
- 无

## 回滚预案
- `git revert` 即可

## 已知限制
- `page.tsx` 为 404 行，未达初始 300 行目标，原因是 G6 图引擎初始化和图状态操作函数紧密耦合，进一步拆分会引入不必要的复杂度
