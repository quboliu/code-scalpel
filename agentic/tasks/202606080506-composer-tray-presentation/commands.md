# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 工作流 | 成功 |
| 2 | `git status --short --branch` | 确认当前分支和工作区状态 | 成功，`main` 与 `origin/main` 同步 |
| 3 | `sed -n '1,280p' web/app/src/components/composer/ReferenceTray.tsx` | 查看 ReferenceTray 当前实现 | 成功 |
| 4 | `sed -n '1,260p' web/app/src/components/composer/CommandChip.tsx` | 查看 CommandChip 当前实现 | 成功 |
| 5 | `rg -n "ReferenceTray\|CommandChip\|referenceKindTone\|referenceKindIcon\|referenceKindLabel\|referenceKindPresentation\|command" web/app/src/components/composer web/app/src/__tests__/components -g '*.tsx' -g '*.ts'` | 搜索 composer presentation 调用分布 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606080506` |
| 7 | `sed -n '1,420p' web/app/src/components/composer/Composer.tsx` | 查看 Composer 如何接入 tray/chip | 成功 |
| 8 | `sed -n '1,240p' web/app/src/components/composer/commandGroups.ts` | 查看命令分组展示规则位置 | 成功 |
| 9 | `rg -n "ReferenceTray\|CommandChip\|aria-label=\"移除引用\"\|取消命令\|reference tray\|command chip" web/app/src/__tests__ web/app/src/components -g '*.tsx' -g '*.ts'` | 搜索已有 tray/chip 测试 | 成功，未发现现有专项测试 |
| 10 | `mkdir -p agentic/tasks/202606080506-composer-tray-presentation` | 创建任务文档目录 | 成功 |
| 11 | `apply_patch` | 创建 `01-requirements.md` / `02-current-state.md` / `03-design.md` / `commands.md` | 成功 |
| 12 | `apply_patch` | 修改 `ReferenceTray` 使用 `referenceKindPresentation`，并新增 `composer-reference-tray.test.tsx` | 成功 |
| 13 | `apply_patch` | 修正测试中 chip 外层 className 断言 | 成功 |
| 14 | `npm test -- src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 运行 Composer 目标测试 | 成功，4 个测试文件、9 个测试通过 |
| 15 | `git diff --check` | 检查 diff 空白问题 | 成功，无输出 |
| 16 | `rg -n "referenceKindTone\|referenceKindIcon\|referenceKindPresentation" web/app/src/components/composer/ReferenceTray.tsx web/app/src/components/composer/BrowseModal.tsx web/app/src/components/composer/MentionPopover.tsx web/app/src/components/composer/referencePresentation.tsx` | 确认 ReferenceTray 不再直接拼 tone/icon | 成功，`ReferenceTray` 只调用 `referenceKindPresentation` |
| 17 | `npm run build` | 本地运行前端 production build | 成功，Next build 通过 |
| 18 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重建并重启前端容器 | 成功，`codescalpel-frontend` 已启动；compose 同步重建/重启依赖的 server/decompiler |
| 19 | `docker ps --filter name=codescalpel-frontend --filter name=codescalpel-server --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'` | 检查前端和 server 容器状态 | 成功，frontend up，server healthy |
| 20 | `curl -fsS -I http://localhost:3000 \| sed -n '1,5p'` | 检查前端 HTTP 可达 | 成功，返回 `HTTP/1.1 200 OK` |
| 21 | `curl -fsS http://localhost:8080/health` | 检查 API health | 成功，返回 healthy |
| 22 | `node -e '<frontend-verify script: type @, select first candidate, measure ReferenceTray>'` | 在真实 `/workbench/doc` 选择 `@` 引用并量测 tray chip | 成功，chip 出现，约 `148x30`，含 icon / remove button，`CONSOLE_ERRORS: 0` |
