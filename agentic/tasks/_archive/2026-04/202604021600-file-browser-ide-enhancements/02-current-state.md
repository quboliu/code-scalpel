# 现状分析

## 文档信息

- Task ID: `202604021600-file-browser-ide-enhancements`
- 日期: 2026-04-02

## 当前实现

### Tab Bar (`tab-bar.tsx`)

- 已实现：单击激活、双击固定（pin）、关闭按钮、文件图标、预览斜体样式
- 未实现：右键菜单、拖拽排序
- 组件结构：`TabBar` 包含 `TabItem`，均已 `React.memo` 包裹
- Props 通过回调向上传递：`onActivate`, `onClose`, `onDoubleClick`

### Zustand Store (`use-file-browser-store.ts`)

- 已有 Tab 相关 actions：`openTab`, `closeTab`, `closeOtherTabs`, `closeAllTabs`, `setActiveTab`, `pinTab`
- 缺少：`reorderTabs` action、`closeTabsToRight` action
- `SidebarView` 类型当前为 `'explorer' | 'search'`，需扩展支持 `'outline'`

### Activity Bar (`activity-bar.tsx`)

- 当前两个入口：Explorer（文件资源管理器）、Search（搜索）
- 需新增第三个入口：Outline（符号大纲）

### Monaco Viewer (`monaco-viewer.tsx`)

- 已集成：只读查看、语法高亮、minimap、代码折叠、行高亮、光标位置回调
- 未集成：DefinitionProvider、Go to Definition
- `editorRef` 已暴露 editor 实例，可用于注册 provider

### API 可用性

- `api.graph.analysis.fileDeclarations(projectId, file)` → 返回 `AnalysisEntity[]`
  - 每个 entity 包含：`id`, `name`, `kind`, `qualified_name?`, `file?`, `start_line?`, `end_line?`, `exported?`, `signature?`
- `api.graph.analysis.entityDetail(projectId, entityId)` → 返回 `AnalysisEntityDetail`
  - 扩展包含：`doc?`, `properties?`, `methods?`, `fields?`, `implements?`, `embeds?`

### 页面组装层 (`page.tsx`)

- 主要逻辑在 `FileBrowserPage` 组件内
- Sidebar 区域根据 `sidebarView` 切换显示 explorer 或 search
- `handleFileSelect` 和 `updateSelectedPath` 已封装好文件切换逻辑

## 关键代码路径

1. 用户点击文件 → `handleFileSelect` → `openTab` + `updateSelectedPath` → URL 更新 → `contentData` query 触发
2. 用户点击 Tab → `handleTabActivate` → `setActiveTab` + `updateSelectedPath`
3. Monaco 挂载 → `handleMount` → 注册光标位置监听
