# 需求分析

## 文档信息

- Task ID: 202604040900-fix-editor-close-and-search-nav
- 日期: 2026-04-04
- 级别: A

## 需求背景

文件浏览器编辑器存在三个缺陷：
1. 最后一个 Tab 无法关闭（关闭后立即重新打开）
2. 全局搜索只覆盖 5 种实体类型，缺少 Variable、Constant、Field、Package
3. Go to Definition 和 Find All References 仅匹配当前文件声明，无法跨文件跳转

## 目标

- 修复最后 Tab 关闭 bug
- 补全全局搜索实体类型覆盖
- 实现跨文件 Go to Definition 和 Find All References

## 非目标

- 不改变编辑器的只读模式
- 不改变 API 后端

## 验收标准

1. 关闭最后一个 Tab 后，编辑器显示空白欢迎页，不自动重新打开
2. 全局搜索能搜到 Variable、Constant、Field、Package 类型实体
3. 在编辑器中对非当前文件定义的符号按 F12 能跨文件跳转
4. Shift+F12 对跨文件符号也能显示引用面板
