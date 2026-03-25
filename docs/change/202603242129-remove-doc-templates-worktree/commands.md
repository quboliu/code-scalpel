# 命令与工具记录

## 文档信息

- Task ID: 202603242129-remove-doc-templates-worktree
- 日期: 2026-03-24

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree list --porcelain` | 核对当前仓库 worktree 列表与目标状态 | ✅ 发现目标 worktree 存在且为 detached HEAD |
| 2 | `git status --short` | 检查主仓库工作区是否干净 | ✅ 无未提交改动 |
| 3 | `ls -ld /home/quboliu/WorkSpace/code-scalpel-doc-templates` | 确认目标目录存在 | ✅ 目录存在 |
| 4 | `git -C /home/quboliu/WorkSpace/code-scalpel-doc-templates status --short` | 检查目标 worktree 是否有未提交内容 | ✅ 发现未跟踪文件 `docs/sharded-brewing-wand.md` |
| 5 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | ✅ 返回 `202603242129` |
| 6 | `find docs/change/202603100322-_template -maxdepth 2 -type f | sort` | 查看交付模板文件 | ✅ 成功 |
| 7 | `sed -n '1,220p' docs/change/202603100322-_template/01-requirements.md` | 参考需求分析模板 | ✅ 成功 |
| 8 | `sed -n '1,220p' docs/change/202603100322-_template/05-delivery.md` | 参考交付总结模板 | ✅ 成功 |
| 9 | `git worktree remove --force /home/quboliu/WorkSpace/code-scalpel-doc-templates` | 强制移除目标 worktree，并删除其未跟踪文件 | ✅ 成功 |
| 10 | `git worktree list --porcelain` | 验证目标 worktree 已从列表中移除 | ✅ 仅剩主 worktree |
| 11 | `test -e /home/quboliu/WorkSpace/code-scalpel-doc-templates; echo $?` | 验证目标目录是否已不存在 | ✅ 返回 `1`，目录已删除 |
| 12 | `git status --short` | 检查当前仓库改动范围 | ✅ 仅新增本次任务文档目录 |
