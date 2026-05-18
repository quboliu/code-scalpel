# 命令与工具记录 — Draw V3 UI 视觉对齐

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 日期: 2026-05-18

## 命令记录（U8 收口阶段）

仅记录 U8 收口阶段（U1b/U2b/U3/U8）实际执行的命令与工具。
任务早期视觉对齐 + 6 引擎修复阶段的命令散落在各 commit 的执行历史中，
关键调试洞察已记入 [[project_draw_v3_status]] 与 03-design.md §「关键调试洞察」。

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status / git log --oneline -10` | 确认当前分支 + 最近 commit | ✅ feat/draw-v3-agent-redesign，up to date |
| 2 | `ls docs/change/` | 列任务目录 | ✅ 找到 202605180029-... |
| 3 | `ls docs/change/202605180029-.../` | 检查已有交付文档 | ✅ 01/02/03/03-amendments + ref-shots/ |
| 4 | Agent (Explore) — 探查 draw V3 实际文件结构 | U1b/U2b 文档回填的事实依据 | ✅ 46 文件 inventory + 死代码清单 |
| 5 | `grep -rn "from.*LeftPanel\|from.*CenterPanel\|from.*DiagramLibraryPanel"` | 确认死代码 | ✅ DrawShell 不引用 |
| 6 | `Read DrawShell.tsx / CanvasArea.tsx / DiagramLibrary.tsx` | 确认实际 UI 路径 | ✅ 两栏 + 模板库 modal + Source 浮窗 |
| 7 | `Write 01-requirements.md` | U1b 回填 v2 版本 | ✅ G3/影响范围/验收标准全部对齐两栏 + 6 引擎 |
| 8 | `Write 02-current-state.md` | U2b 回填真实 inventory | ✅ 含死代码清单 + token 实际使用确认 |
| 9 | `git status / git diff --stat` | 检查变更范围 | ✅ 3 文件 +446 / -184 |
| 10 | `git add 01/02/03 + git commit + git push` | 提交 U1b/U2b 阶段产出 | ✅ commit eae8512 push 到 origin |
| 11 | `Write 03-design.md` | 合并 amendments + finalize commit 拆分 | ✅ |
| 12 | `cat web/app/package.json` | 查前端依赖 list（U3 attribution） | ✅ |
| 13 | `head -50 go.mod` | 查后端依赖 list（U3 attribution，纠正首版猜测） | ✅ |
| 14 | `Write THIRD_PARTY_NOTICES.md` | U3 attribution 合规收口 | ✅ 含视觉模仿来源 + NPM/Go 核心依赖 + 部署镜像 |
| 15 | `Edit THIRD_PARTY_NOTICES.md §3` | 按 go.mod 实证修正后端依赖段 | ✅ |
| 16 | `docker ps --format ...` | 查 drawv3-smoke 容器状态 | ✅ 4 服务 Up |
| 17 | `docker images --filter 'reference=code-scalpel-*:drawv3'` | 查镜像 build 时间 | ✅ frontend 22 分钟前 / server 5 小时前 → 跳过 rebuild |
| 18 | `curl /healthz /api/v1/health /readyz /healthcheck /` | 探查 server 健康端点 | ❌ 全 404 |
| 19 | `grep "GET\|POST" pkg/api/router.go` | 找真实健康端点 | ✅ `/health` + `/ready` |
| 20 | `curl /health` | 健康检查 | ✅ 200 |
| 21 | `curl /ready` | readiness | ⚠ 503 (neo4j 缺失，draw 不依赖) |
| 22 | `docker logs drawv3-server --tail 40` | 看 503 原因 | ✅ neo4j connection error，确认非阻塞 |
| 23 | `cat deployments/docker-compose.drawv3-smoke.yml \| grep DEMO` | 找 demo 凭证 | ✅ admin@codescalpel.local / Admin123456! |
| 24 | `curl POST /api/v1/auth/login` | demo 登录拿 token | ✅ TOKEN_LEN=327 |
| 25 | `curl GET /api/v1/diagrams?page=1&page_size=3` (Bearer) | CORS 修复重点验证 | ✅ 200 + JSON，第一条 drawio builtin 模板 |
| 26 | `docker exec drawv3-server sh ...` | 从 server 容器内 ping plantuml | ❌ exec sh: not found (server 是 distroless) |
| 27 | `docker run --rm --network drawv3-smoke curlimages/curl ... http://plantuml:8080/svg/...` | 从同网络容器 ping plantuml SVG | ✅ 200 + 3059 bytes SVG |
| 28 | `curl /draw` | frontend 静态资源加载 | ✅ 200 |
| 29 | `Write 04-verification.md` | U8 部署与验证文档 | ✅ |
| 30 | `Write 05-delivery.md` | U8 交付总结与闭环 | ✅ |
| 31 | `Write commands.md` | 本文档 | ✅ |
| 32 | `git add THIRD_PARTY_NOTICES.md + 03-design.md + 04/05/commands + git commit + git push` | 收尾提交 | ⏳ 下一步 |

## 工具记录

- **Agent (Explore subagent)** — 用 1 次（步骤 4），获取 46 文件 inventory 与组件职责映射；按 [[project_draw_v3_status]] 记录的「subagent 拿一手证据」纪律使用
- **TaskCreate/TaskUpdate** — 用于贯穿 U1b → U8 的 8 任务管理（避免主 agent 忘记中途事项）
- **docker compose / docker ps / docker images / docker logs / docker run** — drawv3-smoke 状态确认与跨容器网络测试
- **curl** — 健康检查、登录、API 冒烟、PlantUML 子服务连通性测试
- **grep / Read / Edit / Write** — 标准代码与文档读写

## 失败命令

| 命令 | 失败原因 | 处置 |
| --- | --- | --- |
| `curl /healthz` `/api/v1/health` `/readyz` `/healthcheck` `/` | 全部 404；server 真实健康端点是 `/health` + `/ready` | grep router.go 找到正确端点后 retry |
| `docker exec drawv3-server sh -c '...'` | server 镜像无 sh（distroless） | 换 `docker run --rm --network drawv3-smoke curlimages/curl ...` |

## 关联

- 关联记忆：[[project_draw_v3_status]]、[[feedback-cors-credentials]]
- 任务工作流：[[CLAUDE.md]] §「命令与工具记录」
