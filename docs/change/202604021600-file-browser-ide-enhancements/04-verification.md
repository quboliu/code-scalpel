# 部署与验证

## 文档信息

- Task ID: `202604021600-file-browser-ide-enhancements`
- 日期: 2026-04-02

## 构建检查

- `npm run build` ✅ 构建成功，无错误
- files 页面包体积：42.5kB（+3kB，合理增长）
- 首次加载 JS: 183kB

## 类型检查

- 初次构建发现 `Map` 迭代兼容性问题（TypeScript downlevelIteration），已修复为数组方案
- 修复后构建通过，无类型错误

## 变更文件验证

| 文件 | 变更类型 | 状态 |
|------|----------|------|
| `types.ts` | 修改 SidebarView 类型 | ✅ |
| `use-file-browser-store.ts` | 新增 closeTabsToRight, reorderTabs | ✅ |
| `tab-bar.tsx` | 重写：右键菜单 + 拖拽排序 | ✅ |
| `symbol-outline.tsx` | 新增 | ✅ |
| `activity-bar.tsx` | 新增 Outline 入口 | ✅ |
| `monaco-viewer.tsx` | 添加 Go to Definition action | ✅ |
| `index.ts` | 导出 SymbolOutline | ✅ |
| `page.tsx` | 集成所有新功能 | ✅ |

## 冒烟验证

需手动验证（前端功能，需浏览器交互）：

1. Tab 右键菜单弹出和各操作
2. Tab 拖拽排序视觉反馈和排序结果
3. Activity Bar Outline 图标显示
4. Symbol Outline 面板加载和符号分组
5. 点击符号跳转到对应行
6. Monaco 右键 "Go to Definition" 菜单项
7. F12 快捷键触发 Go to Definition
