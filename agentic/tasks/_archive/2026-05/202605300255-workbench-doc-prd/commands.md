# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' /home/quboliu/.agents/skills/to-prd/SKILL.md` | 读取 `to-prd` skill 工作方式 | 成功 |
| 2 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f \| sort` | 查看任务模板文件 | 成功 |
| 3 | `date +%Y%m%d%H%M && git status --short --branch` | 生成 task-id 时间前缀并确认分支状态 | 成功，得到 `202605300255`，当前分支 `feat/workbench-doc` |
| 4 | `sed -n ... agentic/conventions/issue-tracker.md` | 读取 GitHub Issues 约定 | 成功 |
| 5 | `sed -n ... agentic/conventions/triage-labels.md` | 读取 triage 标签约定 | 成功 |
| 6 | `sed -n '1,260p' CONTEXT.md` | 尝试读取领域上下文 | 失败，当前 worktree 无 `CONTEXT.md` |
| 7 | `find docs/adr -maxdepth 1 -type f \| sort \| tail -n 20` | 查看 ADR 列表 | 成功 |
| 8 | `sed -n ... agentic/tasks/202603100322-_template/*.md` | 读取任务模板内容 | 成功 |
| 9 | `mkdir -p agentic/tasks/202605300255-workbench-doc-prd` | 创建任务目录 | 成功 |
| 10 | `apply_patch` | 新增五件套、PRD 和命令记录 | 成功 |
| 11 | `find agentic/tasks/202605300255-workbench-doc-prd -maxdepth 1 -type f \| sort` | 检查任务文件是否齐全 | 成功 |
| 12 | `wc -l agentic/tasks/202605300255-workbench-doc-prd/*.md` | 检查文档规模 | 成功，共 785 行 |
| 13 | `gh auth status` | 检查 GitHub CLI 认证 | 成功 |
| 14 | `gh label list --limit 100 --json name --jq '.[].name'` | 检查远端标签 | 成功，确认缺少 `ready-for-agent` |
| 15 | `gh label create ready-for-agent --description ... --color 0E8A16` | 创建 PRD 发布所需标签 | 成功 |
| 16 | `gh issue create --title ... --body-file ... --label ready-for-agent` | 发布 PRD 到 GitHub Issues | 成功，创建 https://github.com/quboliu/code-scalpel/issues/30 |
| 17 | `apply_patch` | 回填 Issue 链接、验证结果和命令记录 | 成功 |
| 18 | `gh issue view 30 --json number,title,labels,url --jq ...` | 验证 Issue 和标签 | 成功，Issue #30 带 `ready-for-agent` |
| 19 | `rg -n "待创建|待执行|待确认|待最终|阻塞" agentic/tasks/202605300255-workbench-doc-prd` | 检查未回填占位内容 | 成功，发现少量需要修正的占位 |
| 20 | `git status --short --branch` | 检查工作区变更 | 成功，仅新增本任务目录 |
| 21 | `apply_patch` | 清理剩余占位内容并补充命令记录 | 成功 |
| 22 | `rg -n "待创建|待执行|待确认|待最终" agentic/tasks/202605300255-workbench-doc-prd` | 复查未回填占位内容 | 成功，仅命令记录中保留历史搜索字符串 |
| 23 | `git status --short --branch` / `git diff --stat` | 复查提交范围 | 成功，仅新增本任务目录；未跟踪文件不进入 diff stat |
| 24 | `git add agentic/tasks/202605300255-workbench-doc-prd` | 暂存本任务文档 | 成功 |
| 25 | `git commit -m "docs(workbench): 整理 Doc 创作工作台 PRD" -m "task: 202605300255-workbench-doc-prd"` | 提交 PRD 与任务文档 | 成功 |
| 26 | `git push origin feat/workbench-doc` | 推送当前分支 | 成功 |
