# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg --files code-scalpel code-scalpel-v2 ...` | 定位 ADR、AGENTS、关键前后端文件 | 成功 |
| 2 | `sed -n '1,260p' code-scalpel/docs/adr/0031-*.md` | 阅读权威 A' ADR | 成功 |
| 3 | `sed -n '1,240p' code-scalpel-v2/AGENTS.md` | 阅读前端约定 | 成功 |
| 4 | `sed -n '1,220p' code-scalpel/AGENTS.md` | 阅读后端工作流约定 | 成功 |
| 5 | `mkdir -p agentic/tasks/202606301225-drawio-svg-hit-layer` | 创建本任务文档目录 | 成功 |
| 6 | `npm install dompurify @types/dompurify` | 添加 SVG sanitize 直接依赖 | 成功，npm audit 报既有漏洞未处理 |
| 7 | `npm install -D vitest jsdom` | 添加最小前端测试工具 | 成功，npm audit 报既有漏洞未处理 |
| 8 | `drawio --no-sandbox -x -f svg ...` | 生成真实 drawio SVG fixture | 失败：缺少 X server / DISPLAY |
| 9 | `xvfb-run -a drawio --no-sandbox -x -f svg ...` | 生成真实 drawio SVG fixture | 成功 |
| 10 | `npx vitest run lib/studio/...` | 首轮前端新增单测 | 失败：label 空格、sanitize 断言、fixture 路径问题 |
| 11 | `npx vitest run lib/studio/...` | 修复后重跑新增单测 | 成功 |
| 12 | `npx tsc --noEmit` | 前端类型检查 | 成功 |
| 13 | `go test ./pkg/api/drawchat/...` | 后端 drawchat 单测 | 成功 |
| 14 | `go build ./...` | 后端全量构建 | 成功 |
| 15 | `npx vitest run` | 前端完整单测 | 成功 |
| 16 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 部署后端 server | 成功 |
| 17 | `docker compose up -d --build frontend-v2` | 部署 frontend-v2 | 首次失败：Docker npm 10 认为 lock 与 package 不同步 |
| 18 | `docker run --rm --user "$(id -u):$(id -g)" ... npm install --package-lock-only` | 用 Docker Node 20/npm 10 同步 lock | 成功 |
| 19 | `npx tsc --noEmit` / `npx vitest run` | lock 同步后复验前端 | 成功 |
| 20 | `docker compose up -d --build frontend-v2` | 重新部署 frontend-v2 | 成功 |
| 21 | `curl :8080/health` / `curl :4000/studio` | 部署烟测 | 后端 200，前端 307 登录重定向 |
| 22 | `curl POST :8080/api/v1/draw-agent/chat` | targets 命中集成验证 | 成功创建会话，DB query 含权威命中 |
| 23 | `curl POST :8080/api/v1/draw-agent/chat` | targets 为空集成验证 | 成功创建会话，DB query fail-loud 且源码省略 |
| 24 | `docker exec codescalpel-postgres psql ...` | 查询两条 agent_sessions.input.query 断言 | 成功，布尔断言全为 true |
