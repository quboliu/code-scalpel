# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd && git status --short --branch && git log -1 --oneline` | 确认仓库位置、分支状态与最新提交 | 成功，位于 `main`，与 `origin/main` 同步，最新提交 `17e6ff66` |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 指令 | 成功 |
| 3 | `rg -n "type Trigger|refreshTrigger|stripTriggerFragment|handleKeyDown|activeTrigger|setActiveTrigger" web/app/src/components/composer web/app/src/__tests__` | 定位 Composer 触发解析现状 | 成功，命中 `Composer.tsx` |
| 4 | `sed -n '1,220p' CONTEXT.md` | 读取领域词表中 Composer 相关语义 | 成功 |
| 5 | `find docs/adr -maxdepth 1 -type f -print \| sort \| xargs -r -n 1 basename` | 查看 ADR 列表 | 成功 |
| 6 | `sed -n '1,360p' web/app/src/components/composer/Composer.tsx` | 阅读当前 Composer 实现 | 成功 |
| 7 | `ls web/app/src/components/composer && find web/app/src/__tests__/components -maxdepth 1 -type f -name 'composer-*.test*' -print \| sort` | 查看 composer module 与既有测试 | 成功 |
| 8 | `sed -n '1,220p' docs/adr/0015-composer-mention-and-slash-command.md` | 读取 Composer ADR | 成功 |
| 9 | `sed -n '1,220p' web/app/src/__tests__/components/composer-commands.test.tsx` | 参考现有 composer 单测风格 | 成功 |
| 10 | `sed -n '1,200p' web/app/src/components/composer/index.ts` | 查看 composer barrel export | 成功 |
| 11 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606080537` |
| 12 | `mkdir -p agentic/tasks/202606080537-composer-trigger-parsing` | 创建任务目录 | 成功 |
| 13 | `apply_patch` | 新增 01/02/03 与 commands 文档 | 成功 |
| 14 | `apply_patch` | 新增 `composerTriggers.ts`，修改 `Composer.tsx` 与 `index.ts` | 成功 |
| 15 | `apply_patch` | 新增 `composer-triggers.test.ts` | 成功 |
| 16 | `npm test -- src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 运行 composer 目标测试 | 成功，6 个文件、19 个用例通过 |
| 17 | `git diff -- web/app/src/components/composer/Composer.tsx web/app/src/components/composer/composerTriggers.ts web/app/src/components/composer/index.ts web/app/src/__tests__/components/composer-triggers.test.ts` | 检查代码 diff | 成功 |
| 18 | `npm run build` | 运行前端生产构建 | 失败，`useState<Trigger>` 仍引用旧类型名 |
| 19 | `apply_patch` | 将旧类型名改为 `ComposerTrigger` | 成功 |
| 20 | `npm test -- src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 修复类型名后重跑目标测试 | 成功，6 个文件、19 个用例通过 |
| 21 | `npm run build` | 修复类型名后重跑前端生产构建 | 成功 |
| 22 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重建并启动前端容器 | 成功，`codescalpel-frontend` 已重建启动 |
| 23 | `docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'` | 检查容器状态 | 成功，`frontend` Up，`server` healthy |
| 24 | `curl -fsS -I http://localhost:3000` | 检查前端 HTTP | 成功，返回 `HTTP/1.1 200 OK` |
| 25 | `curl -fsS http://localhost:8080/health` | 检查后端健康状态 | 成功，返回 healthy |
| 26 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify skill 指令 | 成功 |
| 27 | `find .agents/skills/frontend-verify -maxdepth 2 -type f -print \| sort` | 查看 frontend-verify 文件 | 成功 |
| 28 | `rg -n "placeholder|Composer|DocAiRail|auto_tag|textarea|composer" web/app/src/app web/app/src/components web/app/src/lib \| head -n 120` | 定位真实页面 composer textarea | 成功 |
| 29 | `node .agents/skills/frontend-verify/verify.cjs --help \|\| true` | 查看验证脚本 CLI | 成功 |
| 30 | `sed -n '1,260p' web/app/src/components/composer/MentionPopover.tsx` | 查看候选浮层 DOM 结构 | 成功 |
| 31 | `sed -n '1,180p' web/app/src/components/doc-workbench/docRegistry.tsx` | 查看 doc Composer registry | 成功 |
| 32 | `sed -n '1,260p' .agents/skills/frontend-verify/verify.cjs` | 查看验证 harness API | 成功 |
| 33 | `node <<'NODE' ... NODE` | 用 puppeteer 对真实 `/workbench/doc` 验证 `@`、`/`、`foo@bar`、`a/b` 与 console error | 成功，两个触发浮层可见，两个误触发场景未打开浮层，console error 为 0 |
| 34 | `view_image /tmp/composer-trigger-at.png` | 检查 `@` 触发截图 | 成功 |
| 35 | `view_image /tmp/composer-trigger-slash.png` | 检查 `/` 触发截图 | 成功 |
| 36 | `git status --short --branch` | 检查工作区状态 | 成功，只有本任务相关改动 |
| 37 | `git diff --stat` | 查看 diff 统计 | 成功 |
| 38 | `git diff -- web/app/src/components/composer/Composer.tsx web/app/src/components/composer/index.ts` | 查看已跟踪代码 diff | 成功 |
| 39 | `sed -n '1,220p' web/app/src/components/composer/composerTriggers.ts && sed -n '1,220p' web/app/src/__tests__/components/composer-triggers.test.ts` | 检查新增 helper 与测试内容 | 成功 |
| 40 | `apply_patch` | 新增 04/05 并补充 commands 记录 | 成功 |
| 41 | `git status --short --branch` | 提交前检查工作区 | 成功，只有本任务相关改动 |
| 42 | `apply_patch` | 补充最终 Git 闭环命令记录 | 成功 |
| 43 | `git add agentic/tasks/202606080537-composer-trigger-parsing web/app/src/components/composer/Composer.tsx web/app/src/components/composer/index.ts web/app/src/components/composer/composerTriggers.ts web/app/src/__tests__/components/composer-triggers.test.ts` | 暂存本任务文件 | 成功 |
| 44 | `git diff --cached --check` | 检查暂存区空白问题 | 成功 |
| 45 | `git diff --cached --stat` | 检查暂存区改动统计 | 成功 |
| 46 | `git commit -m "refactor(composer): 收敛触发解析规则" -m "task: 202606080537-composer-trigger-parsing"` | 提交本任务 | 成功 |
| 47 | `git push` | 推送到远端 `origin/main` | 成功 |
| 48 | `git status --short --branch` | 推送后确认同步状态 | 成功，工作区干净且与 `origin/main` 同步 |
