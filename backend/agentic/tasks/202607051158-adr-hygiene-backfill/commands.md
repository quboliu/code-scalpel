# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `Read docs/adr/0006-java-engine-selection.md`、`0007-rust-engine-selection.md` | 核对两份 ADR 原文与状态头 | 成功，状态均为 accepted（2026-05-26） |
| 2 | `grep -n -B2 -A12 "worker-java-runtime:" / "worker-rust-runtime:" deployments/docker-compose.yml` | 取部署事实：默认引擎与回退开关注释 | 成功，确认 v1.3 Step 3（SootUp）/ Step 5（Joern rust2cpg） |
| 3 | `ls agentic/tasks/ \| grep -iE "soot\|joern\|engine"` | 找早期对比证据任务目录 | 成功，命中 w1-sootup-poc / w1-joern-benchmark |
| 4 | `git log --oneline -S "SootUp Java worker" / -S "Joern v4 rust2cpg" -- deployments/docker-compose.yml` | 追溯切换 commit | 均只命中拆仓初始化 commit 0543925，证明切换发生在拆仓前原单体仓库 |
| 5 | `Edit` × 3 | 回填 0006/0007 superseded + 后记；domain.md 立回填纪律 | 成功（domain.md 第一次 Edit 因未先 Read 失败一次，Read 后重试成功） |
| 6 | `Write` × 3 | 落盘本任务 01/05/commands 三件档案 | 成功 |
| 7 | `git add ... && git commit && git push` | 提交并推送 | 见 05-delivery |
