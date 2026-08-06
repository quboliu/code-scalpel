# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `gh issue view 30 --repo quboliu/code-scalpel --json ...` | 读取 Issue #30 当前 body、状态、标签和评论 | 成功，Issue OPEN，标签 `ready-for-agent`，无评论 |
| 2 | `sed -n '1,260p' agentic/tasks/202605300255-workbench-doc-prd/prd.md` | 读取本地 PRD source of truth | 成功 |
| 3 | `find agentic/tasks -maxdepth 1 -type d \( -name '*workbench-doc*' -o -name '*doccreation*' -o -name '*doc-creation*' \) \| sort` | 查看 Workbench Doc / Doc Creation 相关任务目录 | 成功 |
| 4 | `for d in ...; do sed -n '1,220p' "$d/05-delivery.md"; done` | 读取已有实现阶段交付摘要 | 成功 |
| 5 | `rg -n "Doc Creation MVP|stub|agent_trace_events|..." ...` | 搜索当前代码中的已实现能力和缺口 | 成功，确认 stub、namespace、evidence、recover/fork 等线索 |
| 6 | `find web/app/src/app/(dashboard) -maxdepth 3 -type f ...` | 检查是否存在 document-templates/workbench/tack 等页面文件 | 成功，未发现 document-templates 页面 |
| 7 | `date +%Y%m%d%H%M` | 生成 Stage 0 task-id 时间前缀 | 成功，得到 `202605301001` |
| 8 | `rg -n "DeleteCollection|...|creation-drafts|..." pkg/api/doccollection ...` | 检查 `creation-drafts` collection 删除保护证据 | 成功，发现 Doc Collections 删除接口存在，未发现 slug 保护 |
| 9 | `mkdir -p ... && cat > 01/02/03/prd-closure-matrix/04/05/commands` | 创建 Stage 0 任务档案和 PRD 闭环矩阵 | 成功 |
| 追加 | `apply_patch` | 回填 Stage 8 到 canonical PRD 闭环矩阵 | 成功，US-40 / collaborator 决策 / 权限测试标记为已闭环，并追加 Stage 8 闭环记录。 |
| 追加 | `rm agentic/tasks/202605300255-workbench-doc-prd/prd-closure-matrix.md` | 清理误写到 PRD 任务目录的临时矩阵文件，避免两个 source of truth | 成功。 |
| 追加 | `apply_patch` | 回填 Stage 9 到 canonical PRD 闭环矩阵 | 成功，US-25 / US-26 / US-27 标记为已闭环，并追加 Stage 9 闭环记录。 |
| 追加 | `apply_patch` | 回填 Stage 10 到 canonical PRD 闭环矩阵 | 成功，US-32 / US-33 标记为已闭环，并追加 Stage 10 闭环记录。 |
| 追加 | `apply_patch` | 回填 Stage 11 与校准 canonical PRD 闭环矩阵 | 成功，US-10 / US-31 / US-39 标记为已闭环，并校准 Stage 1-10 过时状态。 |
| 追加 | `rg -n "未实现|部分实现|未验证|部分覆盖|PRD 未闭环" agentic/tasks/202605301001-workbench-doc-stage0-matrix/prd-closure-matrix.md || true` | 检查 canonical PRD 矩阵是否仍有阻塞状态 | 首次仅命中 Stage 8 历史“下一阶段”文字，已改写为非状态描述。 |
| 追加 | `apply_patch` | 清理矩阵中历史“未实现/部分实现”措辞，避免误报 | 成功。 |
| 追加 | `rg -n "未实现|部分实现|未验证|部分覆盖|PRD 未闭环" agentic/tasks/202605301001-workbench-doc-stage0-matrix/prd-closure-matrix.md || true` | 复查 canonical PRD 矩阵阻塞状态 | 通过，无输出。 |
