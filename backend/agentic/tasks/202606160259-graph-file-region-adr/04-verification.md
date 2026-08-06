# 验证记录

验证项目：

- 确认当前 worktree 在 `feat/graph-file-region-geometry` 分支，来自干净 `main`。
- 确认 `docs/adr/` 最高编号为 `0024`，新增编号应为 `0025`。
- 读取 `CONTEXT.md`、ADR 0021、ADR 0023、ADR 0024，确认新 ADR 不冲突，而是补齐文件级几何事实源。
- 检查新增 ADR 与 `CONTEXT.md` 术语是否使用一致。

实际结果：

- `git diff --check` 通过，无 markdown 空白错误。
- `docs/adr/0025-graph-map-file-region-geometry.md` 已人工复读，内容覆盖背景、决策、替代方案、后果、验收约束和相关 ADR。
- feature worktree 当前只包含 `CONTEXT.md`、ADR 0025 和本任务文档改动。
- 主 worktree `main...origin/main` 保持干净。

staged diff 检查通过：8 个文件，157 行新增，`git diff --cached --check` 无输出。
