# 01 需求分析 — .gitignore 新增 errors/ 目录忽略规则

## 文档信息

- Task ID: 202605182247-gitignore-errors-dir
- 任务级别: S 级（单文件 +4 行配置微调）
- 日期: 2026-05-18

## 一段式需求

`errors/` 目录用于存放本地浏览器调试残留物（Next.js 错误栈、Console 转储、截图等，
均为开发期一次性副产物，无业务价值）。前一次任务 202605181325 整理时一度被
amend 进 commit 5b60b96，与远端 8394fa3 分歧；本机已 reset 回远端，
本地仍保留 4 个调试文件备查。

为防止 `errors/` 类目录被任何人误提交污染仓库，给 `.gitignore` 加一条目录级忽略。

## 验收

- `.gitignore` 末尾新增「Local debugging artifacts」分组注释 + `errors/` 一行
- `git status` 不再把 `errors/` 列入 untracked
- `git check-ignore -v errors/error.txt` 命中新规则
