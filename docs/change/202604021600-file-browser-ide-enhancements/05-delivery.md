# 交付总结与闭环

## 文档信息

- Task ID: `202604021600-file-browser-ide-enhancements`
- 日期: 2026-04-02

## 变更说明

### 改了什么

为 VS Code 风格文件浏览器 IDE 新增 4 项增强功能：Tab 右键上下文菜单、Tab 拖拽排序、Symbol Outline 面板、Go to Definition。

### 为什么这么改

上一轮 IDE 升级交付文档中列出的后续待办，本轮优先推进最有价值的 4 项。

### 改动文件清单

**新增文件**:
- `web/app/src/components/file-browser/symbol-outline.tsx` — 符号大纲面板（分组、图标、行号跳转）

**修改文件**:
- `web/app/src/components/file-browser/types.ts` — SidebarView 新增 'outline'
- `web/app/src/components/file-browser/use-file-browser-store.ts` — 新增 closeTabsToRight, reorderTabs
- `web/app/src/components/file-browser/tab-bar.tsx` — 右键菜单 + HTML5 拖拽排序
- `web/app/src/components/file-browser/activity-bar.tsx` — 新增 Outline 入口
- `web/app/src/components/file-browser/monaco-viewer.tsx` — Go to Definition（右键菜单 + F12）
- `web/app/src/components/file-browser/index.ts` — 导出 SymbolOutline
- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` — 集成全部新功能

**交付文档**:
- `docs/change/202604021600-file-browser-ide-enhancements/01-requirements.md`
- `docs/change/202604021600-file-browser-ide-enhancements/02-current-state.md`
- `docs/change/202604021600-file-browser-ide-enhancements/03-design.md`
- `docs/change/202604021600-file-browser-ide-enhancements/04-verification.md`
- `docs/change/202604021600-file-browser-ide-enhancements/05-delivery.md`

### 配置/接口/数据变更

- 无后端 API 变更
- 无新增 npm 依赖
- 无数据库变更

### 回滚预案

纯前端改动，`git revert` 即可回滚。

### 已知限制

- Go to Definition 基于 `fileDeclarations` API 返回的声明列表进行名称匹配，非 LSP 级别精确度
- Tab 拖拽使用 HTML5 原生 Drag & Drop，移动端体验可能不佳
- Symbol Outline 依赖后端分析数据，未分析的文件不会显示符号

## 闭环验收

### 需求完成情况

| 需求项 | 完成状态 |
|--------|----------|
| Tab 右键上下文菜单（关闭、关闭其他、关闭右侧、关闭所有、复制路径） | ✅ |
| Tab 拖拽排序（HTML5 D&D + 视觉反馈 + Store 同步） | ✅ |
| Symbol Outline 面板（分组、图标、行号、点击跳转） | ✅ |
| Activity Bar Outline 入口 | ✅ |
| Go to Definition（Monaco 右键菜单 + F12） | ✅ |
| fileDeclarations 数据查询集成 | ✅ |
| i18n 中英文支持 | ✅ |
| npm run build 通过 | ✅ |

### 验证证据

- `npm run build` 构建成功，无错误、无类型问题
- 包体积合理增长：42.5kB（+3kB）

### 上线建议

可发布。建议上线后关注：
1. Symbol Outline 在大文件（数百个声明）上的渲染性能
2. Go to Definition 的名称匹配准确度
3. 拖拽排序在不同浏览器上的兼容性

### 后续待办

1. Search 面板完整实现（跨文件全文搜索，需后端新增 API）
2. Split View 分屏查看
3. Go to Definition 升级为 LSP 级别精确度（需后端支持位置映射）
4. Find All References（调用 callers/callees API）
