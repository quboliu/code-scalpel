# commands.md — 202607080100-commercial-e2e-skeleton

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed 深度整改TODO计划-20260708.md` | 读取 TODO-004 要求 | 成功 |
| 2 | `git status --short` | 复核前后端工作区状态 | 成功；前端已有未提交变更，后端有既有无关 untracked 任务目录 |
| 3 | `find playwright/e2e/.github` | 读取前端 e2e、Playwright 和 CI 布局 | 成功 |
| 4 | `sed e2e/smoke.spec.ts e2e/helpers/auth.ts playwright.config.ts .github/workflows/ci.yml` | 读取现有验证接缝 | 成功 |
| 5 | `rg/sed market/studio/workbench 源码` | 复核 Market、Studio deep link、legacy alias 当前实现 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202607080100` |
| 7 | `mkdir -p agentic/tasks/202607080100-commercial-e2e-skeleton` | 创建任务目录 | 成功 |
| 8 | `sed src/lib/studio/capabilities.ts` | 首次从根目录读取前端文件 | 失败：漏了前端仓库前缀 |
| 9 | `sed src/lib/studio/capabilities.ts && rg backend studio capabilities` | 复核 Studio capability 端点 | 成功 |
| 10 | `apply_patch` | 新增 commercial e2e、诊断 helper、测试属性和任务 01/02/03 | 成功 |
| 11 | `npm run typecheck` | TypeScript 验证 | 成功 |
| 12 | `E2E_BASE_URL=http://192.168.67.3:8000 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium` | 首次打真实部署 endpoint | 失败：部署产物尚未包含新增 data-testid；且当前 Market 无 diagram_paradigm fixture |
| 13 | `apply_patch` | 增加 `E2E_API_BASE_URL` 本地真实后端代理，并把 diagram_paradigm 缺 fixture 明确记录为可收紧门禁 | 成功 |
| 14 | `npm run typecheck` | 增加 API proxy 后复验类型 | 成功 |
| 15 | `npx next dev -H 127.0.0.1 -p 3001` | 尝试启动临时前端验证服务 | 失败：端口已被占用，未杀进程 |
| 16 | `ss -ltnp 'sport = :3001'` | 复核 3001 占用情况 | 成功 |
| 17 | `npx next dev -H 127.0.0.1 -p 3002` | 启动临时前端验证服务，不触碰正式 3000 | 成功，session `36600` |
| 18 | `E2E_BASE_URL=http://127.0.0.1:3002 E2E_API_BASE_URL=http://192.168.67.3:8000 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium` | 本地当前代码 + 真实后端验证 | 通过但出现一次 flaky：Market 首次冷启动超过 30s，retry 通过 |
| 19 | `apply_patch` | 将 Market 导航改为 `domcontentloaded`，并把 commercial spec 超时提高到 60s | 成功 |
| 20 | `npm run typecheck` | 等待策略调整后复验类型 | 成功 |
| 21 | `E2E_BASE_URL=http://127.0.0.1:3002 E2E_API_BASE_URL=http://192.168.67.3:8000 npx playwright test e2e/commercial-smoke.spec.ts --project=chromium` | 重跑 commercial smoke | 成功，4/4 通过 |
| 22 | `E2E_REQUIRE_MARKET_REFERENCE=1 ... -g "diagram_paradigm"` | 验证 reference ground truth 严格门禁 | 失败，证明当前真实后端缺少 `diagram_paradigm` Market fixture |
| 23 | `rg/sed backend diagram_paradigm seed/service` | 评估后端是否已有可启用 seed | 成功；未发现生产 seed，只有测试 fixture |
| 24 | `npm run build` | 生产构建验证 | 成功；仅既有 lint warnings |
| 25 | `git status --short && git diff --stat` | 复核待提交范围和生成文件 | 成功，发现并清理 `test-results/` |
| 26 | `rm -rf test-results` | 清理 Playwright 生成产物 | 成功 |
| 27 | `apply_patch docs/backend-requests.md + 04/05` | 落盘 backend fixture gap、验证和交付文档 | 成功 |
| 28 | `write_stdin Ctrl-C` | 停止临时 Next dev server session `36600` | 成功 |
| 29 | `git add <exact TODO-004 files>` | 精确暂存本任务文件，不带入既有脏文件 | 成功 |
| 30 | `git diff --cached --check` | 提交前 whitespace 检查 | 成功 |
| 31 | `git diff --cached --stat/name-only` | 复核暂存统计和文件清单 | 成功 |
| 32 | `git status --short` | 确认既有 CLAUDE/OpenAPI/package/vitest 变更未暂存 | 成功 |
