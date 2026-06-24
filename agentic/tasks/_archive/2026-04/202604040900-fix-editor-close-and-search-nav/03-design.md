# 方案设计

## 文档信息

- Task ID: 202604040900-fix-editor-close-and-search-nav
- 日期: 2026-04-04

## 方案

### Fix 1: Tab 关闭竞态

将 "Sync selected path to tab" effect 改为仅响应 `selectedPath` 变化：
- 用 `useRef` 保存 `activeTabId` 的最新值，避免将其加入依赖数组
- Effect 仅在 `selectedPath` 变化时执行

### Fix 2: 搜索类型补全

在 `search-panel.tsx` 中：
- 将 `searchTypes` 扩展为 9 种：加入 Variable、Constant、Field、Package
- 新增对应的 useQuery hooks
- 合并到结果列表，复用现有排序逻辑
- 为新增类型添加 badge 颜色

### Fix 3: 跨文件 Go to Definition / Find References

在 `monaco-viewer.tsx` 中：
- 当本地声明匹配失败时，通过 `catalogEntities` API 全局搜索符号
- Go to Definition: 找到后调用 `onGoToDefinition` 跳转到目标文件行
- Find References: 找到后调用 `onFindReferences` 显示引用面板
- 需要将 `projectId` 和 API base URL 传入 MonacoViewer

**传递方式**: 新增 `projectId` prop 给 MonacoViewer，在 Monaco action 的 run 函数中直接调用 fetch。

## 变更点清单

| 文件 | 变更 |
|------|------|
| `page.tsx` | 修改 sync effect，传 projectId 给 MonacoViewer |
| `search-panel.tsx` | 扩展 searchTypes + 新增 queries + 颜色 |
| `monaco-viewer.tsx` | 新增 projectId prop，跨文件查找逻辑 |

## 回滚方案

纯前端改动，git revert 即可。
