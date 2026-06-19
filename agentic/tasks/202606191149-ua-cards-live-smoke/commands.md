# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify skill 指令 | 成功 |
| 2 | `sed -n '1,260p' AGENTS.md` | 读取 worktree 工程纪律 | 成功 |
| 3 | `git status --short --branch` | 确认分支与工作区状态 | 成功，位于 `feat/ua-cards-live-smoke-gate` |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202606191149` |
| 5 | `rg --files ... scripts .agents frontend web app ui internal tests` | 搜索脚本、README 与 package 文件 | 失败，`frontend`/`app`/`ui` 路径不存在；同时列出已有相关文件 |
| 6 | `rg -n "cards|Knowledge|Files|Learn|view=cards|codesets/.*/graph|data-testid|aria-label|role=\"tab\"" ...` | 搜索 Cards 相关选择器与入口 | 失败，因包含不存在路径；输出中仍找到 Cards 相关文件 |
| 7 | `sed -n '1,260p' .agents/skills/frontend-verify/verify.cjs` | 查看可复用 Puppeteer harness | 成功 |
| 8 | `sed -n '1,220p' scripts/shot-cardview.cjs` | 查看现有 Cards 截图脚本 | 成功 |
| 9 | `sed -n '1,220p' scripts/package.json && sed -n '1,220p' web/app/package.json` | 查看 Node/Puppeteer 依赖与脚本入口 | 成功 |
| 10 | `rg -n "data-testid=..." ...` | 搜索 Cards 稳定 test id | 成功 |
| 11 | `mkdir -p ... && cp ... commands.md` | 创建任务文档并复制模板 | 失败，模板目录没有 `commands.md` |
| 12 | `rg --files agentic/tasks/202603100322-_template agentic/tasks/202606191149-ua-cards-live-smoke` | 检查模板与已创建文件 | 成功 |
| 13 | `sed -n ... CardsGraphView.tsx / CardsHeader.tsx / CardsSidebar.tsx / CardsKnowledgeGraphCanvas.tsx / CardsLearnPanel.tsx / CardsFilterPanel.tsx` | 查看 Cards 关键交互和 test id 位置 | 成功 |
| 14 | `rg -n "codesets|projects|/projects" web/app/src internal` | 确认 codeset 发现接口 | 成功，确认 `/projects?page_size=...` |
| 15 | `rg -n "auth/login|Authorization|CS_API_URL" web/app/src internal scripts` | 确认登录和 token 使用约定 | 成功 |
| 16 | `apply_patch` | 新增任务文档、Cards UA live smoke 脚本和 scripts README | 成功 |
| 17 | `chmod +x scripts/verify-ua-cards-parity.cjs && node --check scripts/verify-ua-cards-parity.cjs` | 设置脚本可执行并做静态语法检查 | 成功 |
| 18 | `node scripts/verify-ua-cards-parity.cjs --help` | 校验 CLI 帮助输出 | 成功 |
| 19 | `CS_BASE_URL=http://localhost:3000 CS_API_URL=http://localhost:8080/api/v1 CS_CODESET_ID=dry-run node scripts/verify-ua-cards-parity.cjs --dry-run` | 校验 dry-run 脱敏摘要 | 成功 |
| 20 | `git status --short` | 检查工作区变更范围 | 成功，仅新增任务文档、脚本和 README |
| 21 | `node --check scripts/verify-ua-cards-parity.cjs && node scripts/verify-ua-cards-parity.cjs --help >/tmp/ua-cards-help.out && CS_BASE_URL=http://localhost:3000 CS_API_URL=http://localhost:8080/api/v1 CS_CODESET_ID=dry-run node scripts/verify-ua-cards-parity.cjs --dry-run >/tmp/ua-cards-dry-run.out` | 最后一轮基础验证 | 成功 |
| 22 | `find agentic/tasks/202606191149-ua-cards-live-smoke -maxdepth 1 -type f -printf '%f\n' | sort` | 确认任务文档齐备 | 成功，包含 01-05 与 `commands.md` |
| 23 | `git add -N ... && git diff --check` | 预检查新增文件补丁 | 成功 |
| 24 | `git diff --cached --stat` | 查看 staged 变更统计 | 成功，8 个新增文件 |
| 25 | `git add agentic/tasks/202606191149-ua-cards-live-smoke scripts/README.md scripts/verify-ua-cards-parity.cjs && git diff --cached --stat` | 正式 stage 任务变更并检查统计 | 成功，8 个新增文件 |
| 26 | `git add agentic/tasks/202606191149-ua-cards-live-smoke/commands.md && git diff --cached --check && git diff --cached --stat` | 补充命令记录后复查 staged diff | 成功 |
| 27 | `git commit -m "feat(scripts): 新增 Cards UA live 冒烟脚本" -m "task: 202606191149-ua-cards-live-smoke"` | 提交任务变更 | 成功，初始提交 `e241efb7` |
| 28 | `git commit --amend --no-edit` | 将补充的 commit 命令记录合入同一提交 | 成功 |
