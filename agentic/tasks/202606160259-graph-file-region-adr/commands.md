# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "ADR|adr|decision|决策" ...` | 查找 ADR 流程属于哪个 skill | 成功，确认主流程在 `grill-with-docs` |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/grill-with-docs/SKILL.md` | 读取 `grill-with-docs` 流程 | 成功 |
| 3 | `sed -n '1,220p' /home/quboliu/.agents/skills/grill-with-docs/ADR-FORMAT.md` | 读取 ADR 格式和触发条件 | 成功 |
| 4 | `find docs -maxdepth 3 -type f ...` | 查找现有 ADR 编号 | 成功，最高为 `0024` |
| 5 | `git status --short --branch` | 确认 `main` 状态 | 成功，`main` 干净且同步远端 |
| 6 | `sed -n '1,220p' CONTEXT.md` | 读取领域词表 | 成功 |
| 7 | `sed -n '1,240p' docs/adr/0021-deterministic-map-layout.md` | 读取地图确定性布局 ADR | 成功 |
| 8 | `sed -n '1,260p' docs/adr/0023-graph-map-visualization.md` | 读取 graph map ADR | 成功 |
| 9 | `sed -n '1,260p' docs/adr/0024-unified-graph-road-network.md` | 读取统一路网 ADR | 成功 |
| 10 | `git worktree list` | 检查现有 worktree | 成功 |
| 11 | `git branch --list 'feat/graph-file-region-geometry'` | 检查目标分支是否存在 | 成功，分支不存在 |
| 12 | `test -e ../code-scalpel-graph-file-region-geometry && echo exists || echo missing` | 检查目标 worktree 路径 | 成功，路径不存在 |
| 13 | `git worktree add ../code-scalpel-graph-file-region-geometry -b feat/graph-file-region-geometry main` | 从干净 `main` 创建专门 worktree / 分支 | 成功 |
| 14 | `date +%Y%m%d%H%M` | 生成任务目录时间前缀 | 成功，`202606160259` |
| 15 | `rg -n "图谱地图化可视化|世界坐标|RoadSegment|RelationshipPath|Map Road Artifact|文件" CONTEXT.md` | 定位 graph map 词表位置 | 成功 |
| 16 | `sed -n '198,246p' CONTEXT.md` | 读取 graph map 词表片段 | 成功 |
| 17 | `apply_patch` | 新增 ADR、补 `CONTEXT.md` 术语、写任务文档 | 成功 |
| 18 | `git diff --stat` / `git diff --check` / `sed -n '1,260p' docs/adr/0025-graph-map-file-region-geometry.md` / `git status --short --branch` | 初次验证时发现 `apply_patch` 写入了主 worktree 而不是 feature worktree | 部分失败，`sed` 在 feature worktree 找不到新 ADR |
| 19 | `git status --short --branch` / `git diff --stat` | 确认主 worktree 中只有本轮误写的 ADR 相关改动 | 成功 |
| 20 | `git stash push -u -m file-region-adr-transfer` | 将误写到主 worktree 的本轮改动暂存以迁移到 feature worktree | 成功 |
| 21 | `git stash apply stash@{0}` | 在 feature worktree 应用 ADR 改动 | 成功 |
| 22 | `git stash drop stash@{0}` | 清理临时 stash | 成功 |
| 23 | `git diff --stat` | 查看 feature worktree 已跟踪文件 diff | 成功，显示 `CONTEXT.md` 变更 |
| 24 | `git diff --check` | 检查 markdown 空白错误 | 成功，无输出 |
| 25 | `sed -n '1,260p' docs/adr/0025-graph-map-file-region-geometry.md` | 复读新增 ADR 内容 | 成功 |
| 26 | `git status --short --branch` | 确认 feature worktree 改动范围 | 成功，包含 `CONTEXT.md`、ADR 和任务文档 |
| 27 | `git status --short --branch` | 确认主 worktree 状态 | 成功，`main...origin/main` 干净 |
| 28 | `apply_patch` | 补充验证记录和命令记录 | 成功 |
| 29 | `git add CONTEXT.md docs/adr/0025-graph-map-file-region-geometry.md agentic/tasks/202606160259-graph-file-region-adr && git diff --cached --stat && git diff --cached --check` | 暂存并检查 staged diff | 失败，发现 ADR 中 markdown 尾随空格 |
| 30 | `perl -pi -e 's/[ \\t]+$//' docs/adr/0025-graph-map-file-region-geometry.md` | 机械清理 ADR 尾随空格 | 成功 |
| 31 | `git add CONTEXT.md docs/adr/0025-graph-map-file-region-geometry.md agentic/tasks/202606160259-graph-file-region-adr && git diff --cached --stat && git diff --cached --check` | 重新暂存并检查 staged diff | 成功，8 个文件，151 行新增，无空白错误 |
| 32 | `apply_patch` | 补充最终验证结果和命令记录 | 成功 |
| 33 | `git add CONTEXT.md docs/adr/0025-graph-map-file-region-geometry.md agentic/tasks/202606160259-graph-file-region-adr && git diff --cached --stat && git diff --cached --check` | 最终暂存并检查 staged diff | 成功，8 个文件，157 行新增，无空白错误 |
| 34 | `apply_patch` | 同步最终 staged diff 行数 | 成功 |
| 35 | `git commit -m "docs(graph): 记录文件地块几何 ADR" -m "task: 202606160259-graph-file-region-adr"` | 提交 ADR 与任务文档 | 成功 |
| 36 | `git push -u origin feat/graph-file-region-geometry` | 推送 feature 分支 | 成功 |
