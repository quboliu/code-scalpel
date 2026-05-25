# 部署与验证

## 文档信息

- Task ID: 202604040900-fix-editor-close-and-search-nav
- 日期: 2026-04-04

## 构建检查

- `npx next build` ✅ 通过，无编译错误

## 验证场景

### Bug 1: 最后一个 Tab 关闭

- 场景：只剩一个 Tab 时点击关闭按钮
- 预期：Tab 关闭后显示空白欢迎页，不自动重新打开
- 原理验证：sync effect 现在只依赖 `selectedPath`，不会因 `activeTabId` 变化而触发重新打开

### Bug 2: 全局搜索补全

- 场景：在搜索面板输入变量名/常量名
- 预期：能搜到 Variable、Constant、Field、Package 类型的实体
- 变更：searchTypes 从 5 种扩展到 9 种，新增 4 个 useQuery hook

### Bug 3: 跨文件跳转

- 场景：在编辑器中对非当前文件定义的符号按 F12
- 预期：通过 catalogEntities API 全局查找后跳转到目标文件
- 场景：Shift+F12 查找跨文件符号的引用
- 预期：全局查找后显示引用面板
