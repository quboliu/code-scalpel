# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` / `git log -1 --oneline` | 确认当前分支和最新提交 | 成功，当前为 `main...origin/main`，最新提交 `f30bc71d` |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 工作流 | 成功 |
| 3 | `sed -n '1,220p' CONTEXT.md` | 读取领域词表中 Composer / `/` 命令语义 | 成功 |
| 4 | `find docs/adr -maxdepth 1 -type f -name '*.md' -print | sort` | 查看 ADR 列表，定位 Composer 相关 ADR | 成功 |
| 5 | `sed -n '1,260p' docs/adr/0015-composer-mention-and-slash-command.md` | 读取 Composer `@` / `/` 决策 | 成功 |
| 6 | `sed -n '1,260p' web/app/src/components/composer/Composer.tsx` | 分析 Composer 当前命令选择实现 | 成功 |
| 7 | `sed -n '1,220p' web/app/src/components/composer/useCommands.ts` / `commandGroups.ts` / `types.ts` | 分析命令候选与类型契约 | 成功 |
| 8 | `sed -n '1,240p' web/app/src/__tests__/components/composer-commands.test.tsx` / `composer-reference-selection.test.tsx` | 对齐现有测试风格 | 成功 |
| 9 | `mkdir -p agentic/tasks/202606080947-composer-command-selection` | 创建任务目录 | 成功 |
| 10 | `apply_patch` | 新增任务文档、`useCommandSelection.ts`、测试，并接回 `Composer.tsx` / `index.ts` | 成功 |
| 11 | `npm test -- src/__tests__/components/composer-command-selection.test.tsx src/__tests__/components/composer-overlay-state.test.tsx src/__tests__/components/composer-keyboard-navigation.test.tsx src/__tests__/components/composer-reference-selection.test.tsx src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 运行 Composer 相关目标测试 | 成功，10 个测试文件、46 个测试通过 |
| 12 | `npm run build` | 本地运行前端 production build | 成功，Next build 通过 |
| 13 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重建并重启前端容器 | 成功，`codescalpel-frontend` 已重建启动；compose 同步重建/重启 server 与 decompiler |
| 14 | `docker ps --filter name=codescalpel --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'` | 检查容器状态 | 成功，frontend up，server/decompiler healthy |
| 15 | `curl -fsS -I http://localhost:3000` | 检查前端 HTTP 可达 | 成功，返回 `HTTP/1.1 200 OK` |
| 16 | `curl -fsS http://localhost:8080/health` | 检查 API health | 成功，返回 `{"service":"code-scalpel-api","status":"healthy"}` |
| 17 | `sed -n '1,260p' .agents/skills/frontend-verify/SKILL.md` / `verify.cjs` | 读取真实前端验证 harness 用法 | 成功 |
| 18 | `node - <<'NODE' ...`（frontend-verify harness，凭证仅经 env 注入） | 在真实 `/workbench/doc` 输入 `/`，选择 `/auto_tag`，量测 command chip | 成功，chip 文本 `auto_tag`、约 `93x30`、clear button 存在、`CONSOLE_ERRORS: 0` |
| 19 | `git diff --check` | 检查 diff 空白问题 | 成功，无输出 |
| 20 | `git diff --stat && git status --short` | 查看本次改动范围 | 成功 |
| 21 | `rg -n "Admin123456\|CS_PASSWORD\|token" agentic/tasks/202606080947-composer-command-selection` | 确认任务文档未落凭证明文 | 无匹配，`rg` 退出码 1，符合预期 |
