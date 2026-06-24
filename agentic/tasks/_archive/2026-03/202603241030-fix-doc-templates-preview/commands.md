# 命令与工具记录

## 文档信息

- Task ID: 202603241030-fix-doc-templates-preview
- 日期: 2026-03-24

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree list` | 确认 worktree 路径 | ✅ 找到 doc-templates worktree |
| 2 | `go build ./...` | Go 编译检查 | ✅ 通过 |
| 3 | `grep exampleArticle/example_article/extractExampleArticle` | 确认旧引用已全部清除 | ✅ 无匹配 |
| 4 | `grep hasExampleArticle` | 确认旧变量名已全部替换 | ✅ 无匹配 |
