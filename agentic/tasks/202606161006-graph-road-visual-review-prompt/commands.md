| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务 id | 成功；`202606161006` |
| 2 | `git status --short --branch` | 确认当前工作区状态 | 成功；`main...origin/main` |
| 3 | `sed -n '1,260p' /tmp/handoff-edge-routing-KJ5WSV.md` | 读取上一轮整理的 Claude prompt 主体 | 成功 |
| 4 | `sed -n '260,360p' /tmp/handoff-edge-routing-KJ5WSV.md` | 读取 prompt 尾部输出风格要求 | 成功 |
| 5 | `mkdir -p agentic/tasks/202606161006-graph-road-visual-review-prompt` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 写入需求、Claude prompt、交付和命令记录 | 成功 |
