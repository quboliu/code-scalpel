# commands.md：W2 P0.3 agent A/B

> task-id：202605260810-v1.1-sprint-W2-P0.3-agent-ab

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 sub-task 文档 | 落盘 design | ✅ |
| 2 | Claude 加 CS_AGENT_GRAPH_FIRST_DISABLED env var | toggle baseline arm | ⏳ |
| 3 | docker-compose up + .api_key 配 | 部署 | ⏳（依赖用户）|
| 4 | bash run.sh --arm baseline --runs 3 | A/B 跑 | ⏳ |
| 5 | bash run.sh --arm with-graph-first --runs 3 | A/B 跑 | ⏳ |
| 6 | python3 compare.py | 报告 | ⏳ |
| 7 | Write docs/engineering/agent-ab-2026-05-26.md | 报告落盘 | ⏳ |
| 8 | git commit | 闭环 | ⏳ |
