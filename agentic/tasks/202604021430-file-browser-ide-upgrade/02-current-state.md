# 现状分析

## 文档信息

- Task ID: `202604021430-file-browser-ide-upgrade`
- 日期: 2026-04-02

## 当前功能实现位置

所有文件浏览器逻辑集中在单个文件中：
- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` (1279 行)

该文件包含以下内联定义的组件和功能：
- 工具函数 (30-127 行): nodeMatchesFilter, findFirstBrowsableFile, collectAncestorPaths 等
- 样式常量 (129-182 行): NODE_STYLES, EDGE_STYLES 等
- FileGraphView (186-493 行): AntV G6 图谱渲染组件
- NodeTable (497-569 行): 节点数据表
- EdgeTable (573-631 行): 边关系表
- AnalysisView (635-895 行): 图分析视图容器
- FileBrowserPage (899-1279 行): 主页面组件

## 关键代码路径

### 文件树渲染
```
FileBrowserPage → renderNode() (递归函数，行 1072-1093)
```
- 递归渲染所有文件树节点，无虚拟化
- 使用 inline function，每次渲染重新创建
- inline style `paddingLeft` 每个节点每次渲染生成新对象

### 代码显示
```
FileBrowserPage → <table> (行 1253-1268)
```
- 使用 HTML table 逐行渲染 `<tr>`
- 无语法高亮（纯文本显示）
- 无虚拟化，大文件全量渲染到 DOM

### 数据流
```
useQuery('file-tree') → treeData → visibleRoot (过滤) → renderNode
useQuery('file-content') → contentData → fileLines → <table>
useQuery('file-graph') → fileGraphData → AnalysisView → FileGraphView
```

## 已知问题

### 性能问题
1. **文件树无虚拟化**: renderNode 递归渲染所有节点到 DOM
2. **代码显示无虚拟化**: fileLines.map 生成所有 `<tr>` 元素
3. **无 React.memo**: FileGraphView, NodeTable, EdgeTable, AnalysisView 均无 memo 包裹
4. **事件处理函数无 useCallback**: toggleExpand, updateSelectedPath, toggleCodeTheme (行 1051-1070)
5. **O(n×m) 路径后缀生成**: graphFilePaths 计算 (行 967-980)
6. **React Query staleTime 过短**: 全局 60s (providers.tsx)

### 功能缺失
1. 无语法高亮
2. 无多 Tab 标签页
3. 无键盘快捷键体系
4. 无 Command Palette / Quick Open
5. 无右键上下文菜单
6. 无 Activity Bar / Status Bar
7. 无文件类型图标（仅通用 FileText 图标）
8. 无代码折叠、minimap 等编辑器特性
9. 无全局文件搜索

### 架构问题
1. 1279 行的单文件组件，违反单一职责
2. 子组件未拆分为独立文件
3. 无组件间状态隔离

## 与本次需求相关的模块

- **API 层**: `web/app/src/lib/api.ts` — 文件树、文件内容、图谱查询接口
- **i18n**: `web/app/src/lib/i18n.tsx` — files.* 翻译键
- **UI 组件**: `web/app/src/components/ui/` — Button, Badge, Tabs 等基础组件
- **布局**: `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` — 外层布局

## 可能受影响的上下游

- 图分析页面 (`graph/page.tsx`) 引用了相同的 NODE_STYLES 和 EDGE_STYLES，拆分时需注意共享
- 其他页面通过 URL 跳转到 files 页面 (`/codesets/{id}/files?path=...&line=...`)，URL 参数协议不能改变
