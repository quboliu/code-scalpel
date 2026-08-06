# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认分支与工作区状态 | 成功，位于 `main`，与 `origin/main` 同步 |
| 2 | `git log -1 --oneline` | 确认最新提交 | 成功，最新提交 `e8a32350` |
| 3 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 指令 | 成功 |
| 4 | `sed -n '1,340p' web/app/src/components/composer/Composer.tsx` | 阅读当前 Composer 键盘 navigation 实现 | 成功 |
| 5 | `rg -n "highlight|activeCount|handleKeyDown|ArrowDown|ArrowUp|isComposing|selectCommandRow|selectReferenceCandidate|MentionPopover" web/app/src/components/composer web/app/src/__tests__/components` | 定位键盘 navigation 相关代码与测试 | 成功 |
| 6 | `sed -n '92,118p' CONTEXT.md` | 读取领域词表中 Composer 相关条目 | 成功 |
| 7 | `sed -n '1,220p' docs/adr/0015-composer-mention-and-slash-command.md` | 读取 Composer ADR | 成功 |
| 8 | `sed -n '1,220p' web/app/src/__tests__/components/composer-reference-selection.test.tsx` | 参考现有 hook 测试风格 | 成功 |
| 9 | `sed -n '1,220p' web/app/src/components/composer/index.ts` | 查看 composer barrel export | 成功 |
| 10 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606080906` |
| 11 | `mkdir -p agentic/tasks/202606080906-composer-keyboard-navigation` | 创建任务目录 | 成功 |
| 12 | `apply_patch` | 新增 01/02/03 与 commands 文档 | 成功 |
| 13 | `apply_patch` | 新增 `useComposerKeyboardNavigation.ts`，修改 `Composer.tsx` 与 `index.ts` | 成功 |
| 14 | `apply_patch` | 新增 `composer-keyboard-navigation.test.tsx` | 成功 |
| 15 | `npm test -- src/__tests__/components/composer-keyboard-navigation.test.tsx src/__tests__/components/composer-reference-selection.test.tsx src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 运行 composer 目标测试 | 成功，8 个文件、34 个用例通过 |
| 16 | `git diff -- web/app/src/components/composer/Composer.tsx web/app/src/components/composer/useComposerKeyboardNavigation.ts web/app/src/components/composer/index.ts web/app/src/__tests__/components/composer-keyboard-navigation.test.tsx` | 检查代码 diff | 成功 |
| 17 | `npm run build` | 运行前端生产构建 | 成功 |
| 18 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重建并启动前端容器 | 成功，`codescalpel-frontend` 已重建启动 |
| 19 | `docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'` | 检查容器状态 | 成功，`frontend` Up，`server` healthy |
| 20 | `curl -fsS -I http://localhost:3000` | 检查前端 HTTP | 成功，返回 `HTTP/1.1 200 OK` |
| 21 | `curl -fsS http://localhost:8080/health` | 检查后端健康状态 | 成功，返回 healthy |
| 22 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify skill 指令 | 成功 |
| 23 | `sed -n '1,220p' web/app/src/components/composer/CommandChip.tsx` | 查看 command chip DOM | 成功 |
| 24 | `sed -n '110,180p' web/app/src/components/composer/MentionPopover.tsx` | 查看命令浮层 DOM 与高亮行结构 | 成功 |
| 25 | `node <<'NODE' ... NODE` | 用 puppeteer 对真实 `/workbench/doc` 验证 Esc、ArrowDown+Enter、command chip 与 console error | 成功，`@` Esc 关闭，`/` 选择 `auto_tag`，console error 为 0 |
| 26 | `view_image /tmp/composer-keyboard-command.png` | 检查 command chip 截图 | 成功 |
| 27 | `git status --short --branch` | 检查工作区状态 | 成功，只有本任务相关改动 |
| 28 | `git diff --stat` | 查看 diff 统计 | 成功 |
| 29 | `git diff -- web/app/src/components/composer/Composer.tsx web/app/src/components/composer/useComposerKeyboardNavigation.ts web/app/src/components/composer/index.ts web/app/src/__tests__/components/composer-keyboard-navigation.test.tsx` | 查看代码 diff | 成功 |
| 30 | `apply_patch` | 新增 04/05 并补充 commands 记录 | 成功 |
| 31 | `git status --short --branch` | 提交前检查工作区 | 成功，只有本任务相关改动 |
| 32 | `git add agentic/tasks/202606080906-composer-keyboard-navigation web/app/src/components/composer/Composer.tsx web/app/src/components/composer/index.ts web/app/src/components/composer/useComposerKeyboardNavigation.ts web/app/src/__tests__/components/composer-keyboard-navigation.test.tsx` | 暂存本任务文件 | 成功 |
| 33 | `git diff --cached --check` | 检查暂存区空白问题 | 成功 |
| 34 | `git diff --cached --stat` | 检查暂存区改动统计 | 成功 |
| 35 | `git commit -m "refactor(composer): 收敛键盘导航规则" -m "task: 202606080906-composer-keyboard-navigation"` | 提交本任务 | 成功 |
| 36 | `git push` | 推送到远端 `origin/main` | 成功 |
| 37 | `git status --short --branch` | 推送后确认同步状态 | 成功，工作区干净且与 `origin/main` 同步 |
