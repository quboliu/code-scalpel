# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成本次任务目录时间前缀 | 成功，输出 `202606071448` |
| 2 | `git log --date=iso-local --pretty=format:'%h%x09%ad%x09%an%x09%s' --since='2026-06-05 00:00:00' --until='2026-06-08 00:00:00'` | 查看当前分支三天内提交摘要 | 成功，当前 `main` 返回 13 个提交 |
| 3 | `git log --date=iso-local --name-status --pretty=format:'commit %H%nDate: %ad%nAuthor: %an%nSubject: %s' --since='2026-06-05 00:00:00' --until='2026-06-08 00:00:00'` | 查看当前分支三天内提交涉及文件 | 成功，确认 0605 主要为 doc-collections / codesets / space / skills，0607 为文档落盘 |
| 4 | `git branch --show-current` | 确认当前分支 | 成功，当前分支为 `main` |
| 5 | `git log --date=iso-local --pretty=format:'%h%x09commit:%cd%x09author:%ad%x09%s' --since='2026-06-05 00:00:00' --until='2026-06-08 00:00:00'` | 对比 commit date 与 author date | 成功，当前分支这些提交的两类日期一致 |
| 6 | `git log --date=short --pretty=format:'%cd' --since='2026-06-05 00:00:00' --until='2026-06-08 00:00:00' | sort | uniq -c` | 当前分支按天统计提交数 | 成功，0605 为 11 个，0607 为 2 个，0606 为 0 个 |
| 7 | `git log --all --date=iso-local --pretty=format:'%h%x09%cd%x09%D%x09%s' --since='2026-06-05 00:00:00' --until='2026-06-08 00:00:00'` | 查看所有本地可见引用三天内提交 | 成功，发现 0606 有大量 feature 分支 homepage 提交 |
| 8 | `git log --all --date=short --pretty=format:'%cd' --since='2026-06-05 00:00:00' --until='2026-06-08 00:00:00' | sort | uniq -c` | 所有本地可见引用按天统计提交数 | 成功，0605 为 11 个，0606 为 24 个，0607 为 9 个 |
| 9 | `git status --short` | 确认记录前工作区状态 | 成功，工作区原本干净 |
| 10 | `apply_patch` | 新增本次 git log 查询的交付记录和命令记录 | 成功，新增 `05-delivery.md` 与 `commands.md` |
| 11 | `git status --short` | 确认新增文件范围 | 成功，仅新增 `agentic/tasks/202606071448-git-log-0605-0607/` |
| 12 | `git log --date=iso-local --pretty=format:'%h%x09%ad%x09%an%x09%s' --since='2026-06-04 00:00:00' --until='2026-06-05 00:00:00'` | 查看当前分支 2026-06-04 提交摘要 | 成功，当前 `main` 返回 24 个提交 |
| 13 | `git log --all --date=iso-local --pretty=format:'%h%x09%cd%x09%D%x09%s' --since='2026-06-04 00:00:00' --until='2026-06-05 00:00:00'` | 查看所有本地可见引用 2026-06-04 提交摘要 | 成功，返回 24 个提交，数量与当前 `main` 一致 |
| 14 | `git log --date=short --pretty=format:'%cd' --since='2026-06-04 00:00:00' --until='2026-06-05 00:00:00' | sort | uniq -c` | 当前分支 2026-06-04 按天统计提交数 | 成功，0604 为 24 个 |
| 15 | `git log --all --date=short --pretty=format:'%cd' --since='2026-06-04 00:00:00' --until='2026-06-05 00:00:00' | sort | uniq -c` | 所有本地可见引用 2026-06-04 按天统计提交数 | 成功，0604 为 24 个 |
| 16 | `git log --date=iso-local --name-status --pretty=format:'commit %H%nDate: %ad%nAuthor: %an%nSubject: %s' --since='2026-06-04 00:00:00' --until='2026-06-05 00:00:00'` | 查看当前分支 2026-06-04 提交涉及文件 | 成功，确认 0604 主要涉及 ADR 0016 收口、Composer / Cody、文件浏览器、部署环境和文档体系 |
| 17 | `apply_patch` | 追加 2026-06-04 查询结论与命令记录 | 成功，更新本任务 `05-delivery.md` 与 `commands.md` |
