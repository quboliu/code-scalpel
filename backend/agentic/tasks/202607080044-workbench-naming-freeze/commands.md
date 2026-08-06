# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed improve-codebase-architecture/SKILL.md + LANGUAGE.md` | 读取架构整改 skill 与 Module/Interface/Seam 术语 | 成功 |
| 2 | `update_plan` | 建立 TODO-003 执行计划 | 成功 |
| 3 | `sed 深度整改TODO计划 TODO-003/Sprint 0` | 读取 TODO-003 要求 | 成功 |
| 4 | `sed AGENTS.md + backend AGENTS.md` | 复核工作区与后端工程纪律 | 成功 |
| 5 | `git status --short && git branch --show-current` | 复核后端分支和既有无关脏文件 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202607080044` |
| 7 | `rg workbench... .` | 首次全量扫描后端目录 | 成功，输出巨大，确认历史任务档案会污染门禁范围 |
| 8 | `find .github workflows scripts && sed .github/workflows/*.yml` | 读取 CI 与脚本布局 | 成功 |
| 9 | `sed ADR 0032 + CONTEXT flagged ambiguity` | 复核 TODO-002 冻结语义 | 成功 |
| 10 | `git grep workbench... excluding agentic tasks` | 盘点 tracked 非任务档案命中 | 成功 |
| 11 | `git grep -l workbench...` | 获取命中文件列表 | 成功 |
| 12 | `git grep workbench... pkg/internal/scripts/docs/...` | 聚焦当前实现、脚本和文档命中 | 成功 |
| 13 | `mkdir -p agentic/tasks/202607080044-workbench-naming-freeze` | 创建任务目录 | 成功 |
| 14 | `sed doccreation/agent/seed/drawtools/studio/scripts/docs` | 读取关键命中上下文，判断分类 | 成功 |
| 15 | `apply_patch docs/design/hf-frontend-rebuild-v1.md` | 修正 TODO-002 遗留矛盾：Studio 不应被禁止 | 成功 |
| 16 | `git grep -c workbench... scoped paths` | 统计 allowlist 文件级命中数量 | 成功，初始为 61 个文件 / 187 行命中；接入 CI 后为 62 个文件 / 188 行命中 |
| 17 | `apply_patch add 01/02/03/commands.md` | 落盘需求、现状、设计和命令日志 | 成功 |
| 18 | `apply_patch migration doc + allowlist + check script + CI` | 新增迁移表、冻结门禁脚本、allowlist，并接入 CI | 成功 |
| 19 | `chmod +x scripts/check-workbench-naming.sh && bash scripts/check-workbench-naming.sh` | 首次运行命名冻结脚本 | 失败：CI 新增脚本路径命中未登记 |
| 20 | `apply_patch ci step + allowlist` | 去掉 CI step 文案中的 Workbench，并登记脚本路径命中 | 成功 |
| 21 | `bash scripts/check-workbench-naming.sh` | 运行命名冻结脚本 | 成功 |
| 22 | `bash scripts/check-workbench-naming.sh /dev/stdin` | 注入假新增命中，验证 fail-closed | 非零退出但诊断缺文件名，需修脚本 |
| 23 | `printf .tmp/workbench-naming-probe.txt && bash scripts/check-workbench-naming.sh probe` | 用临时文件验证 fail-closed | 非零退出但仍暴露单文件 rg 计数无文件名 |
| 24 | `rg --with-filename/-H probe tests` | 验证本机 rg 单文件计数输出行为 | 确认 `rg -c` 单文件只输出计数 |
| 25 | `apply_patch check-workbench-naming.sh` | 对 extra probe 文件自行加路径前缀 | 成功 |
| 26 | `bash scripts/check-workbench-naming.sh` | 复验现有命中通过 | 成功 |
| 27 | `printf .tmp/workbench-naming-probe.txt && bash scripts/check-workbench-naming.sh probe` | 复验新增命中 fail-closed | 成功，脚本非零退出并报告 `.tmp/workbench-naming-probe.txt` |
| 28 | `rm -f .tmp/workbench-naming-probe.txt` | 清理 fail-closed 临时文件 | 成功 |
| 29 | `git grep -c ... | wc/awk` | 复核最终 allowlist baseline | 成功，62 个文件 / 188 行命中 |
| 30 | `apply_patch baseline docs` | 同步迁移表和任务设计中的 baseline 说明 | 成功 |
| 31 | `bash -n scripts/check-workbench-naming.sh && bash scripts/check-workbench-naming.sh` | 最终脚本语法与当前基线验证 | 成功 |
| 32 | `printf .tmp/workbench-naming-probe.txt && bash scripts/check-workbench-naming.sh probe` | 最终 fail-closed 验证 | 成功，脚本按预期非零退出 |
| 33 | `git diff --check && git diff --stat` | whitespace 与 diff 摘要验证 | 成功 |
| 34 | `rg stale Studio pattern with bad double-quote shell quoting` | 复核 TODO-002 遗留矛盾 | 失败：shell 反引号被当命令替换 |
| 35 | `rg stale Studio pattern with single-quote shell quoting` | 用单引号重跑遗留矛盾复核 | 成功，无命中 |
| 36 | `rm -f .tmp/workbench-naming-probe.txt` | 串行清理临时 probe 文件 | 成功 |
| 37 | `apply_patch root TODO + 04/05 task docs + commands` | 标记 TODO-003 完成并补验证/交付 | 成功 |
| 38 | `apply_patch root commands.md` | 追加根命令日志 TODO-003 分节 | 成功 |
| 39 | `bash -n scripts/check-workbench-naming.sh && bash scripts/check-workbench-naming.sh && git diff --check` | 最终语法、门禁和 whitespace 验证 | 成功 |
| 40 | `git status --short && git diff --stat` | 复核待提交范围 | 成功 |
| 41 | `rg TODO-003/TODO-004 in root TODO && tail commands.md` | 复核总 TODO 和根命令日志 | 成功 |
| 42 | `git add <exact TODO-003 files>` | 暂存本任务文件 | 成功 |
| 43 | `bash scripts/check-workbench-naming.sh` | 暂存后复验门禁 | 成功 |
| 44 | `git commit -m "chore(workbench): freeze legacy naming"` | 提交后端变更 | 待执行 |
| 45 | `git push` | 推送后端当前分支 | 待执行 |
| 46 | `git diff --cached --check` | 暂存后 whitespace 检查 | 失败：`docs/workbench-to-studio-migration.md` 两行尾随空格 |
| 47 | `apply_patch docs/workbench-to-studio-migration.md` | 修复尾随空格 | 成功 |
| 48 | `git add docs/workbench-to-studio-migration.md commands.md && bash scripts/check-workbench-naming.sh && git diff --cached --check` | 重跑暂存后门禁和 whitespace 检查 | 成功 |
| 49 | `sed improve-codebase-architecture/SKILL.md + LANGUAGE.md` | 上下文压缩后重新读取架构整改 skill | 成功 |
| 50 | `git status --short` | 复核暂存区和既有无关 untracked 目录 | 成功 |
| 51 | `git diff --cached --stat` | 复核暂存 diff 摘要 | 成功 |
| 52 | `git diff --cached --name-only` | 复核暂存文件清单 | 成功 |
| 53 | `sed/tail commands.md` | 复核根命令日志和任务命令日志 | 成功 |
| 54 | `git add agentic/tasks/202607080044-workbench-naming-freeze/commands.md` | 暂存补记后的任务命令日志 | 成功 |
| 55 | `bash scripts/check-workbench-naming.sh` | 提交前复验命名冻结门禁 | 成功 |
| 56 | `git diff --cached --check` | 提交前复验 whitespace | 成功 |
| 57 | `git status --short` | 提交前复核暂存范围 | 成功 |
