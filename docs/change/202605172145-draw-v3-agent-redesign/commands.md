# 命令与工具记录

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 日期: 2026-05-17

## 命令记录

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git remote -v` | 探查 GitHub 远端 | ✅ origin = quboliu/code-scalpel |
| 2 | `ls / find draw` 等 | 摸 Draw 模块目录结构 | ✅ 发现 _v2 / _legacy 两套 |
| 3 | `git log --all --oneline \| grep draw` | 列出 Draw 相关 commits | ✅ 找到 Phase 0-5 与压测系列 commit |
| 4 | `git fetch --all --prune` | 拉远端最新 | ✅ |
| 5 | `git rebase main` | 把 skill 配置 commit 重放到 main 顶上 | ✅ 单 commit 重放成功 |
| 6 | `git checkout -b feat/draw-v3-agent-redesign` | 新建任务分支 | ✅ |
| 7 | `mkdir -p docs/change/202605172145-draw-v3-agent-redesign` | 建任务目录 | ✅ |
| 8 | Agent: smart-excalidraw-next 调研 | `git clone --depth 1` + Read 主要源文件 + 摘要 | ✅ 报告约 2400 字 |
| 9 | Agent (Explore): code-scalpel 现状盘点 | grep / Read 多模块 | ✅ 报告约 3000 字 |
| 10 | WebFetch `https://ai-draw-nexus.aizhi.site/` | 取在线演示首页 | ⚠️ 仅得 SPA 空壳；据此判定与开源仓库非同源 |

## 工具记录

- Anthropic Claude（DrawAgent 调研主对话） —— Opus 4.7 (1M context)
- shell: bash / git / find / grep
- 本任务未执行任何代码改动；未启动任何 dev server；未运行任何测试

## P1-α 命令补充（2026-05-17）

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 11 | Agent (Explore): 实施前置摸基础设施 | 摸 PG / migration / Skill / worker / S3 / 路由 / embedding | ✅ 报告约 2000 字，识别 7 处设计偏差 |
| 12 | `grep "postgres\|pgvector" deployments/docker-compose.yml` | 确认当前镜像 | ✅ postgres:16-alpine（无 pgvector） |
| 13 | `find . -name "SKILL.md"` | 摸 skill 文件位置 | ✅ ./skills/<slug>/SKILL.md，6 个已有 |
| 14 | `go get github.com/pgvector/pgvector-go` | 添加 pgvector Go 客户端 | ✅ v0.3.0；pgx 顺带升级到 v5.7.2 |
| 15 | `go build ./...` | P1-α 编译校验 | ✅ 无错 |
| 16 | `go mod tidy` | 整理依赖 | ✅ |
| 17 | `go vet ./internal/models/... ./internal/bootstrap/... ./cmd/server/...` | 静态检查 | ✅ 无告 |

## P1-β 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 18 | `grep "templateHandler\\|template\\." pkg/api/router.go` | 找现有 handler 注册模式 | ✅ 3 处定位 |
| 19 | Read `pkg/api/template/{service,handler,dto}.go` | 摸 service/handler/dto 三件套范式 | ✅ |
| 20 | `go build ./...` | P1-β 编译校验 | ✅ 无错 |

## 备注

- 01-03 + 调研专题已于 commit `6e0b1e2` 落盘
- P1-α (`c8c0a81`) 落 amendments 文档 + 3 个新 model + Job 扩展 + AutoMigrate + 6 模板种子
- P1-β 落 `pkg/api/diagramset/{dto,service,handler}.go` + router 接线（7 endpoints：list / create / get / update / delete / reindex / search）
- Search 当前为 SQL-only 启发式排序；reindex 返回 placeholder JobID；两者均在 P1-γ 接 pgvector / 后台 indexer

## P1-γ 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 21 | `grep "type EmbeddingConfig" internal/config/config.go` | 拿 EMBEDDING_MODEL 配置字段 | ✅ Model / Dimensions |
| 22 | `grep "StartBackgroundTasks\\|embProvider" pkg/api/router.go` | 摸后台任务与 embedding provider 接线模式 | ✅ |
| 23 | Read `pkg/generation/embedding.go` | 摸 EmbeddingProvider interface | ✅ Embed / Dimensions / Available 三个公共方法 |
| 24 | `go build ./...` | P1-γ 编译校验 | ✅ 无错 |
| 25 | `go vet ./internal/... ./pkg/diagramsets/... ./pkg/api/diagramset/... ./pkg/api/ ./cmd/server/...` | 静态检查 | ✅ 无告 |

## 备注

- P1-γ 落 `internal/models/diagram_index_job.go` + `pkg/diagramsets/` 5 个文件（queue / style_features / tagger / indexer / runner）
- pgvector 真 cosine 检索（content / style 两路加权 + SQL baseline）已接通；embedder 未配置时优雅退回 P1-β 启发式
- 后台 runner 在 `Router.StartBackgroundTasks` 中以 goroutine 起，跟随 API server 生命周期
- 自动 enqueue：`DiagramSet` Create / Update 内容字段后即入队（best-effort，错误只记日志不阻断主路径）
- `EnqueueReindex` 改为真入队，返回 job UUID
- 23 模板完整 seed 仍未做（与 indexer 解耦，可单独一个 commit 完成；当前 6 引擎各 1 模板已足够走通端到端冒烟）

## P2 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 26 | Read `pkg/agent/tool.go` | 摸 Tool / LLMAwareTool / ToolParam / ToolCategory 定义 | ✅ |
| 27 | Read `pkg/agent/tools/{register,search,helpers}.go` | 摸现有 21 个工具的注册与实现模式 | ✅ |
| 28 | `find skills/ -name SKILL.md` | 看现有 6 个 skill 的目录结构与 YAML frontmatter | ✅ |
| 29 | Read `pkg/agent/types.go` | 摸 CompletionProvider / CompletionRequest / CompletionResult | ✅ |
| 30 | `go build ./...` | P2 编译校验 | ✅ 无错 |
| 31 | `go vet ./pkg/agent/tools/drawtools/...` | 静态检查 | ✅ |

## 备注

- P2 落 `skills/draw_agent/SKILL.md`（DrawAgent 系统提示 + 14 个 allowed_tools 白名单）
- `pkg/agent/tools/drawtools/` 9 个文件：prompts / helpers / 5 个 Tool 实现 + context_resolver + register
- 3 个 LLM-aware 工具（explain / generate / modify）通过项目的 LLMAwareTool 接口接收 per-call 路由的 provider；不依赖固定 LLM 配置
- `context_resolver` 是一个 hooks-based 解析器：消费方（P6 接入时）注入 4 类 resolver（project / symbol / file / diagram），返回拼好的「[已解析引用]」附加块
- 现有 `pkg/agent` Skill 模型是「Markdown frontmatter + Tool 白名单」非 Go 注册（与原设计 03 §4.1 假设不同），03-amendments §1 已记录；SKILL.md 由 `LoadSkillsFromDir` 在引擎启动时加载
- `RegisterDrawTools` 已挂到 `pkg/api/router.go` 现有 ToolRegistry 构建链

## P3 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 32 | `npm --prefix web/app install react-resizable-panels` | 引入 resizable 库 | ✅ v4.11.1 |
| 33 | `node -e "Object.keys(require('react-resizable-panels'))"` | 确认实际导出（v4 API：Group/Panel/Separator） | ✅ 识别出 v4 与初稿写法不符 |
| 34 | Read `node_modules/react-resizable-panels/dist/*.d.ts` | 摸 v4 API 与 GroupImperativeHandle | ✅ |
| 35 | `npm --prefix web/app exec tsc -- --noEmit` | 前端类型检查 | ✅（与 P3 无关的 codesets test 错保留） |

## 备注

- P3 落 `web/app/src/app/(dashboard)/draw/_v3/` 共 8 个新文件（lib/hooks/components/layout + DrawV3Page）
- `page.tsx` dispatcher 改为 V3 默认；`?engine=v2` / `?engine=legacy` 保留回退
- 三栏弹性布局（Group/Panel/Separator v4 API）+ 折叠 / 全屏 / 持久化（localStorage `drawV3LayoutV1`）+ 主题切换（light/dark/system → `data-theme` + `.dark` class）
- 中栏垂直分屏：Canvas 主区（默认 70%）+ Code（默认 30%，可折叠为 24px 状态条）
- 引擎层 / 项目 hook / 引擎 adapter 100% 复用 V2，仅做 shell 重组；本阶段 AIChat / DiagramLibrary 也复用 V2，等 P4 / P5 替换为 V3 专版

## P4 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 36 | Read `pkg/api/project/handler.go` | 摸 /api/v1/projects 形态以接 @project 候选 | ✅ |
| 37 | `npm exec tsc -- --noEmit` (P4) | 类型检查 | ✅（仅剩与 P4 无关的 codesets test 错） |

## 备注

- P4 落 `_v3/components/chat/`（4 个）+ `_v3/hooks/`（2 个）+ `_v3/lib/types.ts` 共 7 个新文件，并改 RightPanel 接入 AIChatV3
- `MentionInput`：@ popover，diagram / project 走真 API，symbol / file 当前 stub（P6 接通时换实路）
- `useDrawAgentChat`：本期仍走 V2 `/api/draw/chat` endpoint，把 0:JSON 流累成 assistant 消息；若检测到 ```engine 围栏，提取出源码 push 给 onSourceChange 同步 Monaco / Canvas
- `AgentInspector`：折叠组件、当前空态（P6 接通 SSE 后填充 thought / tool_use / tool_result 时间线）
- `AttachmentTabs`：text 实装 / file & image 占位 P4-β
- 设计层面：useDrawAgentChat 已接受 `SubmitPayload.attachments` 与 ChatMessage.events，P6 切换到 V3 SSE 协议只是 body 改写，不动 API 形状

## P5 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 38 | `ls web/app/src/components/ui/` | 确认 shadcn 基件可用（badge/button/card/dialog/tabs/...） | ✅ 15 个 |
| 39 | `npm exec tsc -- --noEmit`（P5-α / β） | 类型检查 | ✅ |

## 备注

- P5-α：左栏 3 Tab（模板库 / 我的图集 / 项目），DiagramLibraryPanel 复用同一组件传 sourceKind；TagFilter chip 行动态从当前 items 推导；DiagramCard 默认两种展示模式 + 3 可选 action
- P5-β：`/diagram-sets` 管理页，引擎 / 来源筛选 + 标签 chip + grid 卡片 + DiagramDetailDrawer（dialog 风格抽屉）+ TagEditor（user 命名空间编辑、auto 只读）
- 抽屉的「重新索引」直接调 reindex API，触发 P1-γ 的后台 runner 重跑当前条目；前端 1.5s 后 refetch 反馈 待索引 计数变化
- 抽屉里的「在 Draw 中打开」走 `/draw?engine=v3#load-diagram=<id>` —— `#load-diagram` 锚的解析由后续 commit 在 DrawV3Page 里接通

## P6 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 40 | Read `pkg/agent/advisor.go` + `pkg/api/advisor/handler.go` | 摸 AdvisorEngine + SSE handler 模式 | ✅ |
| 41 | Read `pkg/generation/provider.go` | 摸 CompletionRequest 实际字段（Model / SystemPrompt / UserPrompt / History） | ✅ |
| 42 | grep Engine API | 确认无 RunSkill 公开方法；决定 P6 不接 Engine，直接调 provider.Complete | ✅ |
| 43 | `go build ./...`（多轮迭代） | P6 后端编译校验 | ✅ |
| 44 | `tsc --noEmit` | P6 前端类型检查 | ✅ |

## 备注

- P6 落 `pkg/api/drawchat/`（dto + service + handler）+ router 接入，新增 `POST /api/v1/draw-agent/chat` 单 SSE 端点
- Service 流程：@ 引用解析（drawtools.ResolveAndAppend，diagram 真接 P1-β）→ system = drawtools.PromptCommon + EngineCheatsheet(engine) → user = message + chart_type + 当前源码 → provider.Complete → 拆 fenced source / prose → SSE 事件（agent.thought / agent.tool_use / source.delta / source.final / chat.delta / done / error）
- drawtools 中 `promptCommon` / `engineCheatsheet` 改为 `PromptCommon` / `EngineCheatsheet` 以便跨包复用
- 前端 useDrawAgentChat 切到 V3 协议：fetch + reader 解析 `event:\ndata:` 帧 → applyEvent 分派；AgentInspector 现在能真正显示工具时间线
- **P6.5 留待**：Engine + 真 ReAct 工具循环（pkg/agent 需新增 RunSkill 公开方法）；symbol / file 引用真接（neo4j search + file tree）；streaming provider 接入（替换 chunkText 合成式流）
- AdvisorEngine 走「POST kick → GET stream」两步；drawchat 选「单 POST SSE」更简洁，session 持久化需要时再升级

## P7 命令补充

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 45 | `go test ./pkg/diagramsets/... ./pkg/agent/tools/drawtools/... -v` | 跑 P7 新增 3 文件 12 unit case | ✅ 全 pass |
| 46 | 写 `scripts/draw-v3-smoke.mjs` | 部署后端到端 smoke 脚本（chromium CDP + REST + SSE） | ✅ 落盘，待部署后执行 |
| 47 | 写 `04-verification.md` / `05-delivery.md` | A 级任务必交付 | ✅ 闭环 |

## 备注

- P7 加 12 unit case 覆盖 style_features / tagger / context_resolver 三个纯函数模块；不依赖 DB / LLM，离线可重复
- 04 文档明确区分「代码层 / 单元层 ✅」与「端到端 ⏸ 待部署执行」；smoke 脚本断言全部 V1-V9 列项
- 05 文档对照 01 / 03 验收项 + 已知限制 + 上线建议；建议初期 V3 为 opt-in feature flag，逐步切默认
- P6.5 / 其余遗留留待新 task-id；本任务以 7 实施 + 1 文档 = 8 commit 收口

## 部署 smoke（drawv3-smoke 隔离 stack）

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 48 | `docker ps` | 摸现有 13 个 codescalpel-* 容器 + 占用端口 | ✅ 识别压测在跑，规划独立 project/端口/卷 |
| 49 | Read `next.config.js` + `src/lib/api.ts` | 摸前端 API base 模式（`resolveApiBase` + `NEXT_PUBLIC_API_URL`） | ✅ 修我 V3 hooks 里的 3 个相对 fetch 路径 |
| 50 | 写 `deployments/docker-compose.drawv3-smoke.yml` | 3 服务最小集（postgres + server + frontend），独立 project/端口/卷/镜像 tag/网络 | ✅ |
| 51 | `docker compose -p drawv3-smoke ... build` | server / frontend `:drawv3` tag | ✅ server 缓存命中秒级 / frontend ~2 分 |
| 52 | `docker compose ... up -d` + 等 health | postgres healthy → server AutoMigrate → frontend | ✅ 3 容器全 up |
| 53 | `docker logs drawv3-server` | 看 `CREATE EXTENSION vector` + 4 张表 + 6 模板 seed | ✅ vector(1536) 列建好 |
| 54 | `curl /api/v1/auth/login` + GET `/diagrams` | V4 验证：login → 列 builtin（6 条）→ q=流程 命中 2 | ✅ |
| 55 | `curl /draw` `?engine=v2` `?engine=legacy` `/diagram-sets` | V1 + V7 dispatcher 不崩 | ✅ 4 路由全 200 |
| 56 | POST `/diagrams/:id/reindex` + 等 12s + 查 jobs / tags | 手动验 runner 端到端 | ✅ status=success / auto tags 写入 |
| 57 | `docker run --rm -v ...:/d alpine rm -rf /d/postgres` | 擦 postgres root-owned 数据卷重跑 | ✅ |
| 58 | Wipe + 重 build + re-up + 验全 6 builtin auto-tagged | 验 bootstrap 修补 | ✅ 6/6 全部 auto tag 出 |

## 部署 smoke 发现 + 修补

- **Bug**：`internal/bootstrap/seed_diagrams.go::EnsureSystemDiagrams` 直接 `db.Create` 6 模板，**跳过了 service 层的 auto-enqueue 路径** —— 冷启动后 builtin 永远不会被 indexer 处理，除非用户手动点 reindex。
- **修补**：seed_diagrams.go 里在 tags 循环之后，对每个新插入的 builtin 额外 `db.Create(&models.DiagramIndexJob{Status: pending})`，让 runner 接管。
- **验证**：wipe → 重 up → 等 12s → 6/6 builtin 全部 `[engine, chart_type]` auto tag 写入，diagram_index_jobs 6 行 success。
- **副产物**：`.dockerignore` 加 `deployments/.data-drawv3` 避免 build context 把 root-owned 数据夹塞进去。

## 部署 smoke 未验项（已被后续带凭证 smoke 补齐）

需要 LLM / Embedding 凭证：V2（chat 真触发）/ V3（@diagram 解析结果在 chat 中可见）/ V5（pgvector cosine style 检索）/ V6（auto tag 加 content/style embedding 双路）。在 shell 注入 `DEEPSEEK_API_KEY` + `EMBEDDING_API_KEY` 后 restart server 即可补全。

## 带凭证 smoke 补测（2026-05-17 后续）

| # | 命令/操作 | 用途 | 结果 |
|---|---|---|---|
| 59 | `awk -F= '{print $1}' code-scalpel/.api_key \| sort -u` | check 4 providers 在 | DEEPSEEK / EMBEDDING / EMBEDDING_BASE / MINIMAX |
| 60 | `set -a; DEEPSEEK_API_KEY=$(awk ...); EMBEDDING_API_KEY=...; ...; set +a` + `docker compose up -d server --force-recreate` | 注入凭证起 server（不 echo 值） | env len 35/35/27 |
| 61 | POST /api/v1/auth/login (admin@codescalpel.local) | 拿 JWT | token len 327 |
| 62 | POST /api/v1/draw-agent/chat with Bearer | V2/V3 SSE 端到端 | ✅ DEEPSEEK 真生成 mermaid 流程图 6 节点 + 4 类 SSE 事件（agent.thought / source.delta / source.final / done） |
| 63 | GET /api/v1/diagrams?q=流程 | V4 keyword 搜索 | ✅ 命中 2 条（基础流程图 / 基础流程 D2） |
| 64 | GET /api/v1/diagrams?source_kind=builtin&page_size=20 | 验 auto tag | ✅ 6/6 全有 auto namespace tag（mermaid/flowchart、d2/flow 等） |
| 65 | POST /api/v1/diagrams/search { style_ref_id } | V5 style search | ⚠️ 首次 matches=[]（无 embedding 数据；解锁见 task 202605172247） |
| 66 | 改 .api_key BASE_URL→SiliconFlow + dim=1024 + 跑 task 202605172247 全流程 | embedding dim 可配置 | ✅ 6/6 indexer success + 12 行 embedding（content + style 各 6）+ V5 5 个真 cosine match |

详细凭证抽取 + ALTER + V5 端到端流程见 `docs/change/202605172247-embedding-dim-configurable/commands.md`。本任务现场触发的「embedding dim 写死 1536 阻塞带凭证 smoke」问题已通过新 P 级 task 解决并解锁 A6 验收。
