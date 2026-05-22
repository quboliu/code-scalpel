# 命令与工具记录

## 文档信息

- Task ID: 202605221300-worktree-location-policy-cleanup
- 日期: 2026-05-22

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 得到 `202605221300` |
| 2 | `git status --short --branch` | 检查任务开始前工作区状态 | 当前 `main...origin/main`，存在 `.antigravitycli/` 和 `.claude/worktrees/` 未跟踪 |
| 3 | `git worktree list --porcelain` | 查看所有 worktree | 确认 3 个 `.claude/worktrees/agent-*` locked worktree 和 1 个上级目录 `feat/overview-enhancement` |
| 4 | `sed -n '1,260p' AGENTS.md` | 阅读当前代理规则 | 确认分支策略未约束 worktree 目录 |
| 5 | `find .claude/worktrees -maxdepth 3 -print \| sort` | 查看 `.claude/worktrees` 内容 | 确认为 3 个完整仓库 worktree |
| 6 | `du -sh .claude/worktrees` | 统计目录大小 | 约 `7.8G` |
| 7 | `git -C .claude/worktrees/agent-* status --short --branch ...` | 检查各 worktree 状态和任务文件 | 三个 worktree 均无未提交改动 |
| 8 | `ps -fp 7749 || true` | 检查 locked worktree 对应 pid | 无进程输出，判断为 stale lock |
| 9 | `for b in worktree-agent-*; do git branch --contains ...; git rev-list ...; done` | 确认分支是否已合入 main | 三个分支均被 `main` 包含，且没有领先 main 的提交 |
| 10 | `du -sh .claude/worktrees/agent-* \| sort -h` | 查看各 worktree 体积 | 每个约 `2.6G` 到 `2.7G` |
| 11 | `for d in .claude/worktrees/agent-*; do git -C "$d" diff --stat; git -C "$d" diff --cached --stat; done` | 复查未提交和暂存改动 | 均为空 |
| 12 | `apply_patch` | 新增需求、现状、方案与命令记录文档 | 已完成 |
| 13 | `apply_patch` | 更新 `AGENTS.md` Worktree 目录约束 | 已新增禁止仓库内部 worktree 和上级分类目录规则 |
| 14 | `git worktree remove --force --force ... && git branch -d ... && git worktree prune && rmdir .claude/worktrees` | 清理三个 stale Claude worktree 和对应本地分支 | ✅ 成功，三个本地分支已删除 |
| 15 | `git worktree list --porcelain` | 验证 worktree 列表 | ✅ 只剩当前仓库和上级目录 `feat/overview-enhancement` |
| 16 | `git branch --list 'worktree-agent-*'` | 验证 agent 分支是否清空 | ✅ 无输出 |
| 17 | `test ! -e .claude/worktrees && echo '.claude/worktrees removed' || find .claude/worktrees -maxdepth 2 -print` | 验证目录是否移除 | ✅ 输出 `.claude/worktrees removed` |
| 18 | `git status --short --branch` | 验证工作区状态 | ✅ 不再显示 `.claude/worktrees/` |
| 19 | `git diff -- AGENTS.md` | 复查 AGENTS 规则变更 | ✅ 仅新增 Worktree 目录约束 |
| 20 | `git diff --stat` | 查看改动统计 | ✅ 业务改动仅 `AGENTS.md` |
| 21 | `apply_patch` | 新增验证和交付文档，更新命令记录 | 已完成 |
| 22 | `git diff --check` | 提交前检查空白错误 | ✅ 通过 |
| 23 | `git status --short --branch` | 提交前检查工作区 | 确认仅本任务改动和无关 `.antigravitycli/` |
| 24 | `find docs/change/202605221300-worktree-location-policy-cleanup -maxdepth 1 -type f -print \| sort` | 检查任务文档齐全 | 确认 6 个文档文件齐全 |
| 25 | `git add AGENTS.md docs/change/202605221300-worktree-location-policy-cleanup && git commit ...` | 提交本任务 | ✅ 提交 `ce15c84` |
| 26 | `git push origin main` | 推送本任务提交 | ✅ 推送成功，远端从 `8275521` 更新到 `ce15c84` |

## 失败或异常命令

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
