# 现状分析

## 左侧边栏内容清单

`GraphStatsSidebar` (280px 固定宽度) 包含：

1. **操作说明**：5 条文字说明（单击、右键、双击、缩放、拖拽）
2. **当前视图统计**：6 个指标卡片（节点数、边数、密度、平均度、孤立节点、包数）
3. **最大出度/入度**：2 行文字
4. **节点类型分布**：表格（带颜色点）
5. **边类型分布**：表格（带颜色线）
6. **包分布**：表格（最多 10 行）
7. **节点列表**：可展开表格（所有可见节点）
8. **边列表**：可展开表格（所有可见边，最多 200 行）
9. **Insights 区块**：
   - 总结统计（6 个指标）
   - 热门库 (hot_libraries)
   - 热门包 (hot_packages)
   - 热门文件 (hot_files)
   - 热门函数 (hot_functions)
   - 入口函数 (entry_functions)
   - 跨包调用 (cross_package_calls)
   - 循环依赖 (cyclic_packages)

## 问题

- 总内容高度可达 2000px+，严重超出视口
- 始终占据 280px 宽度，图谱画布被挤压
- 大量信息同时展示，认知负荷过重
- 节点/边列表功能与 Catalog 页面重复
- 操作说明只需看一次

## 相关页面

- `/codesets/[id]/graph/catalog` — 已有完整实体目录
- `/graph-db/[codesetId]/insights` — 已有独立 Insights 页面
- `/graph-db/[codesetId]/catalog` — 已有独立 Catalog 页面
