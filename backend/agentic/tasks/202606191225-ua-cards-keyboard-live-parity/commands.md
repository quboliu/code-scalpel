# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认分支和工作区状态 | 成功；位于 `main`，仅有既有无关脏文档 |
| 2 | `sed -n ... useCardsKeyboardShortcuts.ts / useCardsDashboardChrome.ts / cardsShortcutRegistry.ts / CardsSearchBar.tsx` | 阅读 Cards 快捷键、chrome 状态和搜索实现 | 成功；确认 `?` 只打开帮助层 |
| 3 | `rg -n "useCardsKeyboardShortcuts|keyboard|helpOpen|openHelp|closeHelp|ua-cards-help|Keyboard" ...` | 查找快捷键相关测试和组件 | 成功；确认测试覆盖注册表但缺少真实页面快捷键验证 |
| 4 | `sed -n ... scripts/verify-ua-cards-parity.cjs` | 阅读 live smoke 当前检查项 | 成功；确认未覆盖键盘路径 |
| 5 | `mkdir -p agentic/tasks/202606191225-ua-cards-keyboard-live-parity` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 修改帮助快捷键 toggle、扩展 live smoke、增加快捷键 hook 测试 | 成功 |
| 7 | `npm test -- ua-cards-keyboard-shortcuts.test.tsx ua-cards-shortcut-registry.test.tsx ua-cards-dashboard-shell.test.tsx` | 运行 focused 前端测试 | 成功；3 个测试文件、9 个用例通过 |
| 8 | `node --check scripts/verify-ua-cards-parity.cjs` | 检查 live smoke 脚本语法 | 成功 |
| 9 | `npm run build` | 运行前端生产构建 | 成功；仅有既有 lint warning |
| 10 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 按 frontend-verify skill 读取真实前端验证规则 | 成功 |
| 11 | `scripts/deploy-frontend-cached.sh` | 部署前端最新构建到 3000 | 成功；`codescalpel-frontend` 重建并启动 |
| 12 | `curl -fsS -o /tmp/code-scalpel-home.html -w '%{http_code}\n' http://localhost:3000` | 验证前端 HTTP 可访问 | 成功；返回 200 |
| 13 | `docker ps --format ... | rg 'codescalpel-frontend|codescalpel-server'` | 验证前后端容器状态 | 成功；frontend 监听 3000，server healthy |
| 14 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=... CS_CODESET_ID=... node scripts/verify-ua-cards-parity.cjs` | 运行 Cards 真实页面冒烟，含快捷键路径 | 成功；所有检查通过，console errors 0 |
| 15 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=... node .agents/skills/frontend-verify/verify.cjs shot ...` | 截图验证真实页面并收集 console error | 成功；截图保存到 `/tmp/ua-cards-keyboard-live.png`，console errors 0 |
| 16 | `view_image /tmp/ua-cards-keyboard-live.png` | 人工查看截图，确认不是错误页或空白页 | 成功 |
| 17 | `git status --short --branch` | 提交前确认工作区状态 | 成功；仅本任务文件与既有无关脏文档并存 |
| 18 | `git add ...` | 仅暂存本任务相关文件 | 成功；未暂存既有无关脏文档 |
| 19 | `git commit -m "feat(cards): 对齐 UA 键盘快捷键冒烟" ...` | 提交本任务代码与文档 | 成功；生成提交 `b407a921` |
| 20 | `git push origin main` | 推送本任务到远端 main | 成功；`f39b5b9e..b407a921` |
