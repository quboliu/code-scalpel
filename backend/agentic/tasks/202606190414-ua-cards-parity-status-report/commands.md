# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && git status --short --branch && git log --oneline -12` | 核对 task-id、分支状态与最近提交 | 成功，确认 `main...origin/main`，最新提交 `237a5898`，仅两个既有无关脏文件 |
| 2 | `find agentic/tasks -maxdepth 2 -type f -name '05-delivery.md' \| sort \| tail -45` | 核对近期 UA Cards 对标任务交付记录 | 成功 |
| 3 | `docker ps --filter name=codescalpel-frontend --filter name=codescalpel-server --format ...` | 核对 3000 前端和 8080 后端运行状态 | 成功，frontend up，server healthy |
| 4 | `mkdir -p agentic/tasks/202606190414-ua-cards-parity-status-report` | 创建轻量汇报任务目录 | 成功 |
