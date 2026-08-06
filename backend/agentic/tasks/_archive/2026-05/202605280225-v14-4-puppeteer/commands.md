# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg --files agentic/tasks/202605280225-v14-4-puppeteer web/app/src/app scripts docs/release` | 查看相关任务、页面、脚本和 release 文件 | 成功，确认只有 brief，尚无目标脚本 |
| 2 | `sed -n '1,220p' CLAUDE.md` | 阅读仓库工程纪律 | 成功，确认需先分析、设计、实施、验证、闭环 |
| 3 | `sed -n '1,240p' agentic/tasks/202605280225-v14-4-puppeteer/brief.md` | 阅读任务 brief | 成功，确认目标脚本、输出目录和验证标准 |
| 4 | `find 'web/app/src/app/(dashboard)/codesets/[id]/graph' -maxdepth 3 -type f -print` | 查看图谱页相关文件 | 成功，确认默认图谱页和 V2/legacy 目录 |
| 5 | `sed -n ... graph/page.tsx V2GraphPage.tsx V2GraphView.tsx` | 分析路由和 React Flow selector | 成功，确认默认 engine 为 V2 React Flow，selector 为 `.react-flow` 和 `.react-flow__node` |
| 6 | `rg -n "localStorage\|auth/login\|projects" web/app/src` | 查认证 token 和项目 API 用法 | 成功，确认 localStorage key 为 `token` |
| 7 | `sed -n '1,180p' agentic/tasks/202603100322-_template/01-requirements.md && sed -n '1,180p' agentic/tasks/202603100322-_template/commands.md` | 查看任务模板 | 部分失败，`commands.md` 模板不存在，后续按 AGENTS.md 表格新建 |
| 8 | `curl -sS ... /api/v1/auth/login && node -e ...` | 实测 admin 登录 API 响应 | 成功，HTTP 200，返回 `token` 和 `user`，token 长度 327 |
| 9 | `curl -sS -H "Authorization: Bearer $TOKEN" /api/v1/projects?page_size=100` | 实测默认样例项目列表 | 成功，返回 total 7，并确认 7 个 default sample 项目 |
| 10 | `rg -n "Ensure.*DemoCodeset\|default sample..." internal scripts web` | 对照默认样例 seed 名称 | 成功，确认 7 个样例名称与 brief 一致 |
| 11 | `rg -n "node_modules\|package-lock\|docs/release" .gitignore scripts/.gitignore` | 确认 `scripts/node_modules` 是否会入库 | 成功，根 `.gitignore` 已忽略 `**/node_modules/` |
| 12 | `apply_patch` | 新增 01-03、`commands.md`、`scripts/package.json`、`scripts/snapshot-samples.sh`、`scripts/snapshot-samples.mjs` | 成功 |
| 13 | `chmod +x scripts/snapshot-samples.sh scripts/snapshot-samples.mjs && bash scripts/snapshot-samples.sh` | 首次安装 puppeteer 并运行截图脚本 | 部分完成；`npm install` 用时约 3 分钟，完成依赖安装、登录和 `00-projects-list.png`，随后因人工检查进程时发送 TERM 被中断，未完成 7 张图谱截图 |
| 14 | `ps -eo ... | rg 'snapshot-samples\|npm install\|puppeteer\|chromium\|node snapshot'` | 检查首次运行无输出时的进程状态 | 成功，确认当时正在执行 `npm install puppeteer@^23` |
| 15 | `kill -TERM 186921 186918 || true` | 中断首次未闭环运行，准备复跑 | 成功；npm 子进程已结束，bash 进程被终止 |
| 16 | `bash scripts/snapshot-samples.sh` | 复跑完整截图脚本 | 成功，生成 8 张 PNG，脚本校验全部大于 30KB，并输出 2 张 spot check 节点数 |
| 17 | `view_image 01-go-prometheus-graph.png` | 人工 spot check 第一张图谱截图 | 成功，可见 React Flow 节点卡片和右侧统计 |
| 18 | `view_image 06-python-fastapi-graph.png` | 人工 spot check 第二张图谱截图 | 成功，可见 React Flow 节点卡片和右侧统计 |
| 19 | `find docs/release/v1.3.1-screenshots -maxdepth 1 -type f -name '*.png' -printf '%f %s\n' \| sort && ... \| wc -l` | 验证 PNG 数量和大小 | 成功，8 张 PNG，全部大于 30KB |
| 20 | `git status --short` | 查看工作区改动范围 | 成功，显示新增任务文档、截图目录和脚本；`codex-output.log` 为任务前已有未跟踪文件 |
| 21 | `apply_patch` | 加强 `snapshot-samples.mjs`：项目列表页截图前等待 7 个样例名出现 | 成功 |
| 22 | `bash scripts/snapshot-samples.sh` | 复跑加强后的脚本 | 失败，登录 API 返回 HTTP 500；后续 curl 证明 8080 正在重启/未就绪 |
| 23 | `curl -sS -i ... /api/v1/auth/login` | 复核登录 API 状态 | 失败，连接被 reset |
| 24 | `docker ps --format ...` 和 `docker logs --tail ... codescalpel-server` | 查看本地 stack 状态和 server 日志 | 成功，确认 `codescalpel-server` 正在 bootstrap，尚未 `Server listening` |
| 25 | `apply_patch` | 给登录和项目列表 API 调用增加网络错误/5xx 短重试 | 成功 |
| 26 | `sleep 120; docker logs --tail 40 codescalpel-server ...; curl ... /auth/login` | 等待 server bootstrap 完成并复核登录 | 成功，日志出现 `Server listening`，登录 HTTP 200 |
| 27 | `bash scripts/snapshot-samples.sh` | 最终复跑完整截图脚本 | 成功，生成 8 张 PNG，脚本校验全部大于 30KB，并输出 2 张 spot check 节点数 |
| 28 | `find docs/release/v1.3.1-screenshots ... && git status --short` | 最终核对 PNG 数量、大小和工作区范围 | 成功，8 张 PNG 全部大于 30KB；未执行 git commit |
