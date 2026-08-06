# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 工作流 | 成功 |
| 2 | `git status --short --branch` | 确认当前分支和工作区状态 | 成功，`main` 与 `origin/main` 同步 |
| 3 | `rg -n "referenceKindPresentation\|candidateSubtitle\|CommandChip\|commandLabel\|buildCommandRows\|MentionPopover\|BrowseModal\|ReferenceTray\|fetchReferenceLabel\|useCandidates\|ComposerReference\|SkillCommand" web/app/src/components/composer web/app/src/__tests__/components -g '*.tsx' -g '*.ts'` | 搜索 Composer 剩余架构摩擦 | 成功 |
| 4 | `ls -1 web/app/src/components/composer && ls -1 web/app/src/__tests__/components \| rg 'composer'` | 查看 Composer 模块和测试分布 | 成功 |
| 5 | `rg -n "commandGroups\|buildCommandRows\|groupLabelKey\|skillCommands\|CommandChip\|composer.command" web/app/src/__tests__ web/app/src -g '*.ts' -g '*.tsx'` | 搜索 command runtime 分布 | 成功 |
| 6 | `sed -n '1,260p' web/app/src/__tests__/components/composer-candidate-catalog.test.ts` | 查看现有 API mock 测试风格 | 成功 |
| 7 | `sed -n '1,220p' web/app/src/components/composer/useCandidates.ts` | 对比已有候选 hook 结构 | 成功 |
| 8 | `sed -n '1,120p' web/app/src/components/composer/index.ts` | 查看 Composer 导出面 | 成功 |
| 9 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606080516` |
| 10 | `sed -n '90,116p' CONTEXT.md && sed -n '104,114p' CONTEXT.md` | 读取 Composer / `/` 命令领域词表 | 成功 |
| 11 | `sed -n '40,145p' docs/adr/0015-composer-mention-and-slash-command.md` | 读取 ADR 0015 命令语义 | 成功 |
| 12 | `mkdir -p agentic/tasks/202606080516-composer-command-runtime` | 创建任务文档目录 | 成功 |
| 13 | `apply_patch` | 创建 `01-requirements.md` / `02-current-state.md` / `03-design.md` / `commands.md` | 成功 |
| 14 | `sed -n '3728,3752p' web/app/src/lib/api.ts` | 查看 `skillCommands` API wrapper | 成功 |
| 15 | `sed -n '70,150p' web/app/src/components/composer/Composer.tsx && sed -n '285,305p' web/app/src/components/composer/Composer.tsx` | 查看待抽取的 command runtime 代码 | 成功 |
| 16 | `apply_patch` | 新增 `useCommands.ts`、更新 `Composer.tsx` / `index.ts`、新增 `composer-commands.test.tsx` | 成功 |
| 17 | `npm test -- src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 运行 Composer 目标测试 | 成功，5 个测试文件、12 个测试通过 |
| 18 | `git diff --check` | 检查 diff 空白问题 | 成功，无输出 |
| 19 | `rg -n "api\\.composer\|SkillCommand\|skillCommands\|setSkillCommands\|skillsLoading\|buildCommandRows\|commandLabel" web/app/src/components/composer/Composer.tsx web/app/src/components/composer/useCommands.ts` | 确认 command runtime 从 Composer 移到 hook | 成功，API 与 skill state 只在 `useCommands.ts` |
| 20 | `npm test -- src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 中断后复跑目标测试 | 失败，`composer-browse-modal.test.tsx` 中 `zod` 双位置断言偶发只看到 1 个 |
| 21 | `npm test -- src/__tests__/components/composer-browse-modal.test.tsx` | 单独复跑 BrowseModal 测试定位失败性质 | 成功，2 个测试通过 |
| 22 | `npm test -- src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 再次复跑 Composer 目标测试合集 | 成功，5 个测试文件、12 个测试通过 |
| 23 | `npm run build` | 本地运行前端 production build | 失败，`Composer.tsx` 缺少 `CommandRow` 类型 import |
| 24 | `apply_patch` | 补回 `import type { CommandRow } from './commandGroups'` | 成功 |
| 25 | `git diff --check` | 修复后检查 diff 空白问题 | 成功，无输出 |
| 26 | `npm test -- src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 修复后复跑 Composer 目标测试 | 成功，5 个测试文件、12 个测试通过 |
| 27 | `npm run build` | 修复后运行前端 production build | 成功，Next build 通过 |
| 28 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重建并重启前端容器 | 成功，`codescalpel-frontend` 已启动；compose 同步重建/重启依赖的 server/decompiler |
| 29 | `docker ps --filter name=codescalpel-frontend --filter name=codescalpel-server --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'` | 检查前端和 server 容器状态 | 成功，frontend up，server healthy |
| 30 | `curl -fsS -I http://localhost:3000 \| sed -n '1,5p'` | 检查前端 HTTP 可达 | 成功，返回 `HTTP/1.1 200 OK` |
| 31 | `curl -fsS http://localhost:8080/health` | 检查 API health | 成功，返回 healthy |
| 32 | `node -e '<frontend-verify script: type /, select skill command, measure CommandChip>'` | 在真实 `/workbench/doc` 选择 `/` skill 命令并量测 command chip | 成功，选中 `auto_tag`，chip 出现，约 `93x30`，`CONSOLE_ERRORS: 0` |
