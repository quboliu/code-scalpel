# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md && git status --short --branch && date +%Y%m%d%H%M` | 读取前端验证技能、确认分支与生成 task-id 时间前缀 | 成功，当前在 `main`，工作区初始干净，时间前缀 `202606180129` |
| 2 | `sed ... CardsGraphView.tsx / CardsHeader.tsx / useCardsKeyboardShortcuts.ts / locales.ts` | 阅读 Cards 入口、Header、快捷键和文案现状 | 成功 |
| 3 | `mkdir -p ... && cp ... commands.md` | 创建 task 目录并复制模板 | 失败，模板目录没有 `commands.md` |
| 4 | `find agentic/tasks/202603100322-_template ... && ls -la agentic/tasks/202606180129-ua-cards-command-palette` | 确认模板文件和已创建文件 | 成功 |
| 5 | `apply_patch` | 写入任务文档、命令面板组件、Header/GraphView/快捷键/导出菜单/文案/CSS 改动 | 成功 |
| 6 | `git diff --check` | 检查 diff 空白和补丁格式 | 多次执行均成功 |
| 7 | `npm run test -- ua-cards-model geojson-api` | 运行 Cards model 与 geojson API 前端测试 | 多次执行均通过，2 个测试文件 / 2 个测试通过 |
| 8 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | Next 生产构建与类型检查 | 多次执行均通过；仓库既有 warning 仍存在 |
| 9 | `docker compose -f deployments/docker-compose.yml build frontend` | 构建 frontend 镜像 | 多次执行均通过；容器内 npm/Next 输出既有 engine/audit/lint warning |
| 10 | `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 替换 3000 frontend 容器 | 多次执行均成功 |
| 11 | `curl -I http://127.0.0.1:3000/codesets/.../graph?view=cards` | 部署后 HTTP 健康检查 | HTTP 200 |
| 12 | `frontend-verify` Node inline Puppeteer 脚本 | 验证命令面板、帮助、语言、主题、搜索、map 回归 | 初次失败发现 `help` 搜索不命中；修复后继续 |
| 13 | `frontend-verify` Node inline Puppeteer 脚本 | 验证帮助面板 Esc 关闭 | 失败，定位到 Esc 到达 document 但 window 冒泡监听不可靠 |
| 14 | `frontend-verify` Node inline Puppeteer 诊断脚本 | 诊断 keydown / keyup 事件阶段 | 成功，确认 `Escape` 到达 document 捕获阶段 |
| 15 | `frontend-verify` Node inline Puppeteer 脚本 | 最终验证按钮、`Ctrl+K`、过滤、帮助、语言、主题、搜索焦点、map 回归 | 成功；console error 0 |
| 16 | `git status --short` / `git diff --stat` | 提交前确认变更范围 | 成功，变更集中在 Cards 前端和本任务文档 |
