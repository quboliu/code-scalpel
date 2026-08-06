# 现状分析

## 文档信息

- Task ID: 202604040900-fix-editor-close-and-search-nav
- 日期: 2026-04-04

## Bug 1: 最后一个 Tab 无法关闭

**根因**: `page.tsx:173-180` 的 "Sync selected path to tab" effect 依赖 `[selectedPath, activeTabId, openTab]`。

关闭 Tab 时执行顺序：
1. `closeTab(id)` 同步更新 zustand → `activeTabId` 变化
2. Effect 触发，此时 `selectedPath` 仍为旧值（URL 异步更新）
3. `activeTabId !== selectedPath` → true → 重新 openTab

**关键路径**: `handleTabClose` → `closeTab` → effect 重新打开

## Bug 2: 全局搜索不完整

**位置**: `search-panel.tsx:38`

`searchTypes = ['Function', 'Method', 'Type', 'Struct', 'Interface']`

缺少 Variable、Constant、Field、Package。API `catalogEntities` 支持这些类型，但前端未查询。

## Bug 3: 跳转功能残缺

**位置**: `monaco-viewer.tsx:93-117` (Go to Definition) 和 `127-148` (Find References)

两个功能都只在 `declarationsRef.current`（当前文件的声明列表）中查找。如果光标所在符号是从其他文件导入的，匹配失败后直接放弃，不做跨文件查找。

API 已有 `catalogEntities` 可按名称全局搜索实体，但 Monaco action 中未调用。
