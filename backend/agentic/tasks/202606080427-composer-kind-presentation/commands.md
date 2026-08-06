# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认当前分支和工作区状态 | 成功，`main` 与 `origin/main` 同步 |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 工作流 | 成功 |
| 3 | `sed -n '1,260p' CONTEXT.md` | 读取领域词表中 Composer / @ 引用相关约束 | 成功 |
| 4 | `find docs/adr -maxdepth 1 -type f -printf '%f\n' \| sort` | 查看 ADR 列表 | 成功 |
| 5 | `rg -n "BrowseModal\|MentionPopover\|kind\|Kind\|presentation\|display\|label\|icon\|entity" . -g '!node_modules' -g '!dist' -g '!build' -g '!vendor'` | 初始全仓搜索 kind presentation 线索 | 成功但输出过宽，噪声大 |
| 6 | `rg --files web \| rg 'BrowseModal\|MentionPopover\|mention\|Mention\|composer\|Composer\|registry\|Reference\|reference'` | 收窄定位 Composer 相关文件 | 成功 |
| 7 | `sed -n '1,260p' docs/adr/0015-composer-mention-and-slash-command.md` | 读取 Composer ADR | 成功 |
| 8 | `rg -n "BrowseModal\|MentionPopover\|mention\|Mention\|Browse\|kind\|label\|icon\|color\|display" web/app web/src web/packages -g '!node_modules'` | 搜索前端相关展示规则 | 失败，`web/src` 与 `web/packages` 不存在；`web/app` 输出仍可用于定位 |
| 9 | `sed -n '1,260p' web/app/src/components/composer/referencePresentation.tsx` | 查看 reference presentation Module | 成功 |
| 10 | `sed -n '1,320p' web/app/src/components/composer/BrowseModal.tsx` | 查看 BrowseModal 调用方式 | 成功 |
| 11 | `sed -n '321,700p' web/app/src/components/composer/BrowseModal.tsx` | 查看 BrowseModal preview 实现 | 成功 |
| 12 | `sed -n '1,320p' web/app/src/components/composer/MentionPopover.tsx` | 查看 MentionPopover 调用方式 | 成功 |
| 13 | `sed -n '1,260p' web/app/src/components/composer/types.ts` | 查看 Composer 类型契约 | 成功 |
| 14 | `sed -n '1,320p' web/app/src/__tests__/components/composer-reference-presentation.test.tsx` | 查看 reference presentation 测试 | 成功 |
| 15 | `sed -n '1,340p' web/app/src/__tests__/components/composer-browse-modal.test.tsx` | 查看 BrowseModal 测试 | 成功 |
| 16 | `sed -n '1,340p' web/app/src/__tests__/components/composer-candidates.test.ts` | 查看 candidate merge 测试 | 成功 |
| 17 | `sed -n '1,180p' web/app/src/components/doc-workbench/docRegistry.tsx && sed -n '1,220p' web/app/src/components/composer/candidateCatalog.ts` | 查看 registry 与 candidate catalog | 成功 |
| 18 | `sed -n '220,520p' web/app/src/components/composer/candidateCatalog.ts` | 查看 candidate catalog 后半部分 | 成功 |
| 19 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606080427` |
| 20 | `cat web/app/package.json` | 查看前端测试和构建脚本 | 成功 |
| 21 | `git log --oneline -5` | 确认近期提交上下文 | 成功 |
| 22 | `mkdir -p agentic/tasks/202606080427-composer-kind-presentation` | 创建任务文档目录 | 成功 |
| 23 | `apply_patch` | 创建 `01-requirements.md` / `02-current-state.md` / `03-design.md` / `commands.md` | 成功 |
| 24 | `apply_patch` | 实施 `referenceKindPresentation` helper，并接入 `BrowseModal` / `MentionPopover` / 测试 | 成功 |
| 25 | `npm test -- src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 运行 Composer 目标前端测试 | 成功，3 个测试文件、8 个测试通过 |
| 26 | `git diff --check` | 检查 diff 空白问题 | 成功，无输出 |
| 27 | `rg -n "^  web:\|container_name:.*web\|3000\|Dockerfile.*web\|next" deployments/docker-compose.yml deployments -g '*.yml' -g '*.yaml'` | 确认前端 compose 服务与端口 | 成功，服务名为 `frontend`，端口 `3000:3000` |
| 28 | `npm run build` | 本地运行前端 production build | 成功，Next build 通过 |
| 29 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md` | 读取前端症状级验证 skill | 成功 |
| 30 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重建并重启前端容器 | 成功，`codescalpel-frontend` 已启动；compose 同步重建/重启依赖的 server/decompiler |
| 31 | `docker ps --filter name=codescalpel-frontend --filter name=codescalpel-server --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'` | 检查前端和 server 容器状态 | 成功，frontend up，server healthy |
| 32 | `curl -fsS -I http://localhost:3000 \| sed -n '1,12p'` | 检查前端 HTTP 可达 | 成功，返回 `HTTP/1.1 200 OK` |
| 33 | `curl -fsS http://localhost:8080/health` | 检查 API health | 成功，返回 healthy |
| 34 | `node .agents/skills/frontend-verify/verify.cjs shot /workbench/doc /tmp/composer-kind-presentation-doc.png` | 对真实部署的 `/workbench/doc` 截图并收集 console error | 成功，截图已保存，`CONSOLE_ERRORS: 0` |
| 35 | `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc` | 对真实部署的 `/workbench/doc` 做 console error 冒烟 | 成功，`CONSOLE_ERRORS: 0` |
| 36 | `view_image /tmp/composer-kind-presentation-doc.png` | 查看 `/workbench/doc` 截图 | 成功，页面显示 AI writing assistant 与 Composer |
| 37 | `node -e '<frontend-verify script: measure /workbench/doc composer>'` | 量测真实页面 Composer textarea 几何 | 成功，textarea 存在，约 `277x78` |
| 38 | `node -e '<frontend-verify script: type @ and measure MentionPopover>'` | 输入 `@` 后量测 MentionPopover | 第一次脚本有 shell 字符串误展开，输出不可靠；随后已重跑修正 |
| 39 | `node -e '<frontend-verify script: type @ and measure MentionPopover>'` | 重新输入 `@` 后量测 MentionPopover | 成功，浮层约 `277x288`，`CONSOLE_ERRORS: 0` |
| 40 | `node -e '<frontend-verify script: click Browse all and measure BrowseModal>'` | 点击 `Browse all…` 后量测 BrowseModal | 第一次脚本变量作用域错误失败，需重跑 |
| 41 | `node -e '<frontend-verify script: click Browse all and measure BrowseModal>'` | 重新点击 `Browse all…` 后量测 BrowseModal | 成功，模态约 `1152x780`，`CONSOLE_ERRORS: 0` |
| 42 | `apply_patch` | 补齐 `04-verification.md` / `05-delivery.md` 并更新命令记录 | 成功 |
