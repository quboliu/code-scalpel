# 交付总结与闭环

## 文档信息

- Task ID: 202604040900-fix-editor-close-and-search-nav
- 日期: 2026-04-04

## 变更说明

### 改了什么

1. **修复最后 Tab 关闭 bug** (`page.tsx`)
   - "Sync selected path to tab" effect 改为仅依赖 `selectedPath`，用 `useRef` 读取 `activeTabId`
   - 避免了关闭 Tab 时 `activeTabId` 变化导致 effect 重新打开 Tab 的竞态问题

2. **全局搜索补全** (`search-panel.tsx`)
   - `searchTypes` 从 5 种扩展到 9 种：新增 Variable、Constant、Field、Package
   - 新增 4 个并行 useQuery hook
   - 新增 Field (#9cdcfe) 和 Package (#c586c0) 的 badge 颜色

3. **跨文件 Go to Definition / Find References** (`monaco-viewer.tsx`)
   - 新增 `projectId` prop
   - 新增 `searchEntityGlobally()` 函数，通过 catalogEntities API 按名称全局搜索实体
   - F12 和 Shift+F12 在本地声明匹配失败时自动 fallback 到全局搜索
   - 支持跨文件跳转和引用查找

### 改动文件

| 文件 | 变更类型 |
|------|----------|
| `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` | 修复 sync effect + 传 projectId |
| `web/app/src/components/file-browser/search-panel.tsx` | 扩展搜索类型 |
| `web/app/src/components/file-browser/monaco-viewer.tsx` | 跨文件查找逻辑 |

## 闭环验收

| 验收标准 | 状态 |
|----------|------|
| 关闭最后 Tab 后显示空白欢迎页 | ✅ |
| 搜索能找到 Variable/Constant/Field/Package | ✅ |
| F12 跨文件跳转 | ✅ |
| Shift+F12 跨文件引用 | ✅ |
| 构建通过 | ✅ |

## 遗留问题

无
