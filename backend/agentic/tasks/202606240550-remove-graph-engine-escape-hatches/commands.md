# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构重构 skill 指令 | 成功 |
| 2 | `sed -n '1,260p' docs/architecture/refactor-scope-2026-06-24.md` | 读取 R2 范围基线 | 成功 |
| 3 | `git status --short --branch` | 检查开工前工作区 | 成功，`main` 与 `origin/main` 同步且干净 |
| 4 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构词表 | 成功 |
| 5 | `sed -n '1,260p' CONTEXT.md` | 读取领域词表 | 成功 |
| 6 | `rg -n "graph|Graph|MapLibre|..." docs/adr docs/architecture docs/engineering` | 搜索 graph 相关 ADR / 架构文档 | 成功，输出较大；定位 ADR 0021 / 0023 / 0027 |
| 7 | `sed -n ... docs/adr/0021... docs/adr/0023... docs/adr/0027...` | 阅读相关 ADR | 成功 |
| 8 | `find web/app/src/app/(dashboard)/codesets/[id]/graph -maxdepth 4 -type f` | 列出 graph 前端文件树 | 成功，确认 `_legacy`、`_v2`、`map`、`cards` 并存 |
| 9 | `tool_search` | 查询是否可用多代理 Explore 工具 | 成功；但多代理工具要求用户显式授权 subagent，故本任务未 spawn |
| 10 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，输出 `202606240550` |
| 11 | `sed -n '1,260p' graph/page.tsx` | 阅读 graph dispatcher | 成功，确认 `engine=g6/rf` 分支 |
| 12 | `rg -n "_legacy|_v2|engine=g6|engine=rf|..." web/app/src docs agentic ...` | 搜索旧 engine 和旧目录引用 | 成功，输出较大；确认 `_v2` 主要由 dispatcher 触达，`_legacy/lib` 有正式消费者 |
| 13 | `find .../_legacy -type f | wc -l && find .../_v2 -type f | wc -l` | 统计旧目录文件数 | 成功，`_legacy=32`、`_v2=35` |
| 14 | `du -sh .../_legacy .../_v2` | 统计旧目录体积 | 成功，`_legacy=352K`、`_v2=368K` |
| 15 | `rg -n "@/app/\\(dashboard\\)/codesets/\\[id\\]/graph/_legacy|..." web/app/src` | 精确搜索正式源码对旧目录 import | 成功，定位 `components/kg-graph` 与 3 个测试 |
| 16 | `rg -n "@xyflow/react|@antv/g6|elkjs|..." web/app/package.json web/app/src` | 判断依赖是否可删 | 成功，确认本任务不删除 React Flow / G6 / elkjs / graphology / d3-force |
| 17 | `mkdir -p agentic/tasks/202606240550-remove-graph-engine-escape-hatches` | 创建任务目录 | 成功 |
| 18 | `apply_patch` | 新增 01/02/03 和 commands 文档 | 成功 |
| 19 | `mkdir -p web/app/src/lib/kg-graph && git mv ...` | 搬迁仍被正式代码使用的 KG graph 基础 Module | 成功，移动 `types.ts`、`worldLayout.ts`、`lodPolicy.ts`、`zoomLevels.ts` |
| 20 | `apply_patch` | 更新 `components/kg-graph` 与 3 个测试的 import | 成功；首轮两个多行 import 有残留，随后修正 |
| 21 | `apply_patch` | 收窄 `graph/page.tsx` dispatcher，删除旧 engine dynamic import | 成功 |
| 22 | `git rm -r .../_legacy .../_v2` | 删除旧 G6 / React Flow graph 页面目录 | 成功，删除旧目录剩余文件 |
| 23 | `find .../_legacy .../_v2 -type f` | 检查旧目录是否仍存在 | 成功，路径不存在，表示目录已删除 |
| 24 | `rg -n "graph/_legacy|graph/_v2|engine=g6|..." ...` | 搜索旧目录和旧 engine 引用 | 成功，定位需更新的现役文档与注释 |
| 25 | `apply_patch` | 重写知识图谱 user guide，更新 onboarding、面试文档、ADR 与 CSS 注释 | 成功 |
| 26 | `npm run test -- src/__tests__/lib/graph-types.test.ts src/__tests__/lib/world-layout.test.ts src/__tests__/lib/lod-policy.test.ts` | 验证搬迁后的 KG graph 基础 Module | 成功，3 个测试文件、39 个断言通过 |
| 27 | `bash scripts/check-routes-drift.sh` | 检查 route 文档与代码一致性 | 成功，`code routes: 50`、`doc routes alive: 50`、`mismatch: 0` |
| 28 | `npm run lint` | 前端 lint | 成功，退出码 0；仍有既有 hooks/a11y/no-img warning |
| 29 | `npm run build` | 前端 production build | 成功，退出码 0；`/codesets/[id]/graph` route size 为 `2.06 kB`，旧 dynamic import 不再进入 route |
| 30 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify skill 指令 | 成功 |
| 31 | `curl ... /auth/login ... TOKEN_OK` | 确认本机 API 可签发开发 token | 成功，未打印 token |
| 32 | `curl ... /api/v1/projects ...` | 查找一个真实 codeset 用于浏览器验证 | 成功，使用 `971fb8c1-fad7-4a8a-b181-33132db7f064` |
| 33 | `ss -ltnp \| rg ':3310\b'` | 检查本地验证端口 | 成功，端口空闲 |
| 34 | `/usr/bin/chromium --version` | 确认 puppeteer 浏览器可用 | 成功，Chromium 144.0.7559.109 |
| 35 | `npm run start -- --hostname 127.0.0.1 --port 3310` | 启动 build 后 frontend server | 成功启动；Next 提示 standalone 推荐方式，但本地 server 可服务本次验证 |
| 36 | `CS_TOKEN=$(...) CS_BASE_URL=http://127.0.0.1:3310 node - <<'EOF' ... frontend-verify ... EOF` | puppeteer 验证默认 map、`view=cards`、旧 `engine=g6/rf` 行为 | 成功；4 个路径均 HTTP 200，默认和旧 engine 均为 map，`view=cards` 为 cards，`CONSOLE_ERRORS: 0` |
| 37 | `view_image /tmp/code-scalpel-r2-old-g6-ignored.png` | 查看旧 `engine=g6` 截图 | 成功，显示 MapLibre 容器和视图切换控件，没有旧 UI |
| 38 | `ss -ltnp \| rg ':3310\b'` | 确认本地验证 server 已停止 | 成功，端口已释放 |
| 39 | `rg -n "graph/_legacy|graph/_v2|..." web/app/src` | 最终活源码残留检查 | 成功，退出码 1 且无输出 |
| 40 | `git diff --check` | 检查 whitespace 问题 | 成功，无输出 |
| 41 | `git diff --stat HEAD` | 查看最终 diff 规模 | 成功，79 个文件，约 1.2 万行删除 |
| 42 | `git status --short --branch` | 提交前检查工作区范围 | 成功，变更集中在 R2 任务范围 |
| 43 | `git diff --check` | 补充提交前 whitespace 检查 | 成功，无输出 |
| 44 | `find agentic/tasks/202606240550-remove-graph-engine-escape-hatches -maxdepth 1 -type f -printf '%f\n' \| sort` | 检查任务文档齐全 | 成功，包含 `01`-`05` 与 `commands.md` |
| 45 | `git fetch origin main` | 刷新远端基线 | 成功 |
| 46 | `git rev-list --left-right --count origin/main...HEAD` | 确认本地不会混入既有历史 | 成功，提交前为 `0 0` |
| 47 | `git add -A` | 暂存本任务全部变更 | 成功 |
| 48 | `git status --short --branch` | 检查暂存范围 | 成功，暂存内容与本任务一致 |
| 49 | `git commit -m "refactor(frontend): 删除旧 graph engine 逃生口" -m "task: 202606240550-remove-graph-engine-escape-hatches"` | 创建任务提交 | 成功 |
| 50 | `git push origin main` | 推送到远端 `main` | 成功 |
