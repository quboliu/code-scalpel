# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed improve-codebase-architecture/SKILL.md + LANGUAGE.md` | 读取架构整改 skill 和术语 | 成功 |
| 2 | `update_plan` | 建立 TODO-002 执行计划 | 成功 |
| 3 | `sed -n '119,224p' 深度整改TODO计划-20260708.md` | 读取 TODO-002/TODO-003 要求 | 成功 |
| 4 | `sed CONTEXT.md && rg Studio/workbench in backend docs` | 检查后端词表和文档命中 | 成功，输出较长被截断 |
| 5 | `rg studio/workbench in frontend/backend selected paths` | 检查前端路由和任务记录事实 | 成功，输出较长被截断 |
| 6 | `git status 双仓` | 检查工作区状态 | 成功，有既有无关脏文件 |
| 7 | `find docs/adr -maxdepth 1 -type f -name '*.md'` | 确认 ADR 编号 | 成功，当前到 0031 |
| 8 | `sed CONTEXT.md selected ranges` | 定位后端过时 Studio/Workbench 语义 | 成功 |
| 9 | `sed frontend Studio CONTEXT and next.config.js` | 复核前端 current semantics 与 `/workbench` 重定向 | 成功 |
| 10 | `find frontend 202607050629-space-studio-unify docs` | 定位 Space×Studio 统一任务记录 | 成功 |
| 11 | `sed frontend task 01/03/04/05` | 读取 Space×Studio 统一需求、设计、验证、交付 | 成功 |
| 12 | `sed backend ADR 0010/0013 and rg selected docs` | 复核旧 ADR 冲突点 | 成功 |
| 13 | `sed README.md and ADR 0008` | 复核 README 与 Doc Workbench 历史 ADR | 成功 |
| 14 | `git log --grep studio/workbench` | 复核相关提交记录 | 成功 |
| 15 | `mkdir -p agentic/tasks/202607081128-studio-product-language` | 创建任务目录 | 成功 |
| 16 | `apply_patch add 01/02/03/commands.md` | 落盘任务分析和设计 | 成功 |
| 17 | `git status --short && rg Studio/Workbench selected docs` | 复核后端当前脏状态和待修文档命中 | 成功 |
| 18 | `sed CONTEXT.md / README.md / ADR 0008/0010/0013 / root TODO` | 读取待修改上下文 | 成功，部分输出较长被截断 |
| 19 | `apply_patch CONTEXT.md` | 修正 Studio / Space / Bucket / Workbench 领域词表 | 成功 |
| 20 | `apply_patch README.md` | 将模块表和 Quickstart 从 Workbench 改为 Studio | 成功 |
| 21 | `apply_patch ADR 0008/0010/0013 + add ADR 0032` | 新增产品语言 ADR 并给旧 ADR 加当前语义注记 | 成功 |
| 22 | `rg Studio/Workbench selected docs && git diff` | 复核命中和差异 | 成功 |
| 23 | `apply_patch ADR 0010/0013` | 收窄旧 ADR 中仍会误读的 Workbench / Studio 聚合语义 | 成功 |
| 24 | `rg high-risk stale phrases` | 扩大到 docs 的高风险旧句子复核 | 一次 shell 反引号转义失败，已重跑 |
| 25 | `rg Workbench/workbench in docs` | 复核后端 docs 中残余 Workbench 命中 | 成功，发现活文档仍有产品态旧词 |
| 26 | `find/sed frontend studio/workbench routes and next.config.js` | 复核前端 `/workbench*` redirect 到 `/studio` 的运行事实 | 成功 |
| 27 | `apply_patch docs/design docs/access-pages docs/hf-design-system` | 修正活文档中的 Studio / Workbench 产品语义 | 成功 |
| 28 | `rg high-risk stale phrases && rg Workbench/workbench focused docs` | 最终语义命中复核 | 成功，仅剩历史/legacy/迁移语境 |
| 29 | `apply_patch ADR 0013/0032` | 移除纠错句中的旧高风险短语本身 | 成功 |
| 30 | `rg TODO-002 in root TODO && sed task docs` | 更新总 TODO 前复核位置和任务文档 | 成功 |
| 31 | `apply_patch root TODO + 03/04/05 task docs` | 标记 TODO-002 完成并补验证/交付记录 | 成功 |
| 32 | `apply_patch root commands.md` | 追加根命令日志 TODO-002 分节 | 成功 |
| 33 | `rg high-risk stale phrases && rg Workbench/workbench focused docs` | 最终冻结语义验证 | 成功，仅剩标题、历史、legacy、迁移规则语境 |
| 34 | `git diff --stat && git diff --name-only && git status --short` | 复核后端待提交文件 | 成功 |
| 35 | `update_plan` | 标记验证完成，进入提交推送 | 成功 |
| 36 | `git add <exact docs/task files>` | 暂存 TODO-002 后端文档变更 | 待执行 |
| 37 | `git commit -m "docs(studio): freeze studio product language"` | 提交后端文档变更 | 待执行 |
| 38 | `git push` | 推送后端当前分支 | 待执行 |
