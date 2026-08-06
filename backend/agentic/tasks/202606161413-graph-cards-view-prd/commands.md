| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat /home/quboliu/.agents/skills/to-prd/SKILL.md` | 按用户确认进入 PRD 阶段，读取 `to-prd` skill 指令 | 成功 |
| 2 | `date +%Y%m%d%H%M && git status --short --branch` | 生成 task-id 时间戳并确认当前分支状态 | 成功，task-id 为 `202606161413-graph-cards-view-prd`，当前在 `main...origin/main` |
| 3 | `sed -n ... agentic/conventions/issue-tracker.md agentic/conventions/triage-labels.md` | 阅读 GitHub Issue 发布约定与 triage 标签映射 | 成功 |
| 4 | `sed -n ... CONTEXT.md docs/adr/0026... docs/adr/0027...` | 阅读 cards 视图相关领域词汇和 ADR 决策 | 成功 |
| 5 | `rg --files agentic/tasks/202603100322-_template` / `sed -n ... template` | 查看任务文档模板，确定本 PRD 任务落盘结构 | 成功 |
| 6 | `gh label list --json name --jq ...` | 检查 GitHub triage 标签是否存在 | 成功，存在 `ready-for-agent` 和 `wontfix` |
| 7 | `rg -n "map/geojson|graph\\.map|mapInsight|..." ...` | 复核当前 graph API、MapLibre、`_v2` 可复用能力 | 成功 |
| 8 | `apply_patch` | 创建 PRD 任务目录、需求、现状、设计、验证、交付和命令记录 | 成功 |
| 9 | `git diff --check && find agentic/tasks/202606161413-graph-cards-view-prd ...` / `sed -n ... 01-requirements.md 03-design.md` | 检查文档空白、确认任务文件完整并复核 PRD/设计内容 | 成功 |
| 10 | `gh issue create --title "PRD: UA 风格 cards graph 视图" --body-file ... --label ready-for-agent` | 将 PRD 发布到 GitHub Issue 并打 `ready-for-agent` 标签 | 成功，创建 https://github.com/quboliu/code-scalpel/issues/47 |
| 11 | `apply_patch` | 将 GitHub Issue #47 链接回填到需求、验证、交付与命令记录 | 成功 |
| 12 | `gh issue view 47 --json number,title,labels,url --jq ...` | 验证 Issue #47 标题、URL 与标签 | 成功 |
| 13 | `git diff --check && git diff -- agentic/tasks/202606161413-graph-cards-view-prd` | 检查最终文档空白并复核 diff | 成功 |
| 14 | `git add agentic/tasks/202606161413-graph-cards-view-prd && git diff --cached --check && git diff --cached --stat` | 暂存 PRD 任务文档并复核范围 | 成功 |
| 15 | `git commit -m ...` | 提交 cards PRD 任务文档 | 成功 |
| 16 | `git push` | 推送 PRD 任务文档到远端 | 成功 |
