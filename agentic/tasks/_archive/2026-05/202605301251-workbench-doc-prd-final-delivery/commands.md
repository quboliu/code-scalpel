# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short && git branch --show-current` | 审计当前 worktree 与分支 | 成功，分支为 `feat/workbench-doc`，存在 Issue #30 相关未提交改动。 |
| 2 | `rg -n "未实现|部分实现|未验证|部分覆盖|PRD 未闭环" ...` | 检查任务文档和矩阵中的未闭环措辞 | 成功；历史阶段文档保留当时状态，canonical 矩阵已单独复查。 |
| 3 | `gh issue view 30 --repo quboliu/code-scalpel --json ...` | 读取 Issue #30 外部状态 | 成功，Issue 当前 OPEN，标签 `ready-for-agent`。 |
| 4 | `git diff --stat` | 检查改动范围 | 成功，改动集中在 Workbench Doc / Doc Creation / Space / DiagramSet / agent / smoke / 任务档案。 |
| 5 | `go test ./pkg/agent ./pkg/api/doccollection ./pkg/api/doccreation ./pkg/api/diagramset ./pkg/api/space` | 最终 Go 核心包验证 | 通过。 |
| 6 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 最终前端类型检查 | 通过。 |
| 7 | `cat > agentic/tasks/202605301251-workbench-doc-prd-final-delivery/...` | 首次创建最终交付任务档案 | 失败：heredoc 未转义反引号，shell 误执行文档中的代码标识；随后已覆盖修复。 |
| 8 | `cat > agentic/tasks/202605301251-workbench-doc-prd-final-delivery/...` | 修复并重写最终交付任务档案 | 成功。 |
| 9 | `rm agentic/tasks/202605301251-workbench-doc-prd-final-delivery/...` | 清理失败 heredoc 误生成的占位文件 | 成功。 |
| 10 | `git add -A && git status --short` | 暂存 Issue #30 全部闭环改动并检查 staged 范围 | 成功；发现失败 heredoc 误生成的 `...` 文件，随后清理。 |
| 11 | `rm agentic/tasks/202605301251-workbench-doc-prd-final-delivery/... && git add -A` | 清理误生成文件并重新暂存 | 成功。 |
| 12 | `git commit -m "feat(workbench-doc): 完成 Workbench Doc PRD 标准闭环" -m "task: 202605301251-workbench-doc-prd-final-delivery"` | 提交 Workbench Doc PRD 闭环改动 | 成功，提交 `21f4ec5`。 |
| 13 | `git status --short --branch && git log --oneline --decorate origin/feat/workbench-doc..HEAD` | 检查分支和待推送提交 | 成功，当前分支 ahead 2，两个提交均为 Workbench Doc PRD 相关。 |
| 14 | `git push` | 推送当前分支 | 成功，`feat/workbench-doc` 推送到 `21f4ec5`。 |
| 15 | `gh issue close 30 --repo quboliu/code-scalpel --comment ...` | 回写闭环摘要并关闭 Issue #30 | 成功，Issue #30 已关闭。 |
