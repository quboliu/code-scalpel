# docs/onboarding 代码导读事实核查报告

> **主持者(Claude)裁决说明（2026-06-04，附在 codex 原始报告之上）**
> 本报告由 codex(gpt-5.5)生成，我已逐条用源码独立复核。结论：codex 18 条里 **17 条成立并已据此修正三份文档**；**唯一例外是 Finding 5（compose 服务数）——codex 说 26 也是错的**：`docker-compose.yml` 顶层只有 `services:`(行1) 和 `networks:`(行760) 两段，codex 数进去的 `codescalpel`、`render-internal`（行761/765）属于 **networks 段下的网络名，不是 service**。`services:` → `networks:` 之间精确数得 **24 个 service**。故文档已改为「24」，而非 README 的 21 或 codex 的 26。
> 其余 CRITICAL/MAJOR（F1 非唯一通道 / F2 JavaEngine 5 个 flag / F3 RAG 两路并发+一路串行 / F4 Embedding 默认 1536 / F6 首页不重定向 / F7 api 命名空间 / F8 DRAW_AI 漂移 / F9 analysis=21 / F10 直接重定向无 banner）+ MINOR（F11~F14）+ F18 残留标签，均复核属实并已修。F15~F17 属「项目记忆/运维经验」，文档保留但已明确标注非源码事实。

## 审核结论概述

本次对 `docs/onboarding/前端篇.md`、`docs/onboarding/后端篇.md` 做了逐行事实核查，并顺带扫描 `docs/onboarding/README.md`。整体判断：两篇导读的主干方向基本可信，尤其是服务拓扑、主要目录、IR 枚举、队列 SKIP LOCKED、CORS Bearer token、Cody/Composer、Agent 三模式等关键结论多有源码支撑；但存在若干会误导新人定位代码的漂移点，集中在“唯一 API 通道”、后端 Java 引擎开关、RAG 并发语义、配置默认值、compose 服务数量、前端依赖版本与路由行为。

发现问题统计：CRITICAL 2 条，MAJOR 8 条，MINOR 4 条，NIT/UNVERIFIABLE 4 条。

## CRITICAL

### Finding 1

- [严重度] CRITICAL
- 位置：`docs/onboarding/前端篇.md:10`、`:134`，原话摘录：`与后端通过一个集中式 API 客户端（src/lib/api.ts，约 4000 行）对接`；`这是前端与后端的唯一通道`
- 问题：`src/lib/api.ts` 是主要 API 客户端，但不是“唯一通道”。源码中多个模块直接 `fetch` 后端或 Next BFF，包括 QA/Agent SSE、渲染代理、GraphRenderer、Monaco 符号查询、Draw hooks 等。这个说法会误导维护者以为改鉴权、base URL、错误处理只需要改 `api.ts`。
- 源码证据：
  - `web/app/src/stores/useTaskStore.ts:410`：`const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null`
  - `web/app/src/stores/useTaskStore.ts:415`：`const response = await fetch(\`${base}/agent/sessions/${task.sessionId}/stream\`, {`
  - `web/app/src/components/graph-renderer/index.tsx:215`：`const res = await fetch(\`${resolveApiBase()}/render/d2\`, {`
  - `web/app/src/components/file-browser/monaco-viewer.tsx:32`：`const res = await fetch(\`${base}/projects/${projectId}/graph/catalog?${params}\`, {`
  - `web/app/src/app/(dashboard)/workbench/draw/hooks/useDiagramSets.ts:77`：`const res = await fetch(\`${resolveApiBase()}/diagrams?${params.toString()}\`, {`
- 建议修正：改为“`src/lib/api.ts` 是主 API 客户端和类型契约集中地；但部分 SSE、渲染代理、Draw/文件浏览器等模块仍直接 `fetch`，改鉴权/base URL 时必须全局搜 `fetch(`、`resolveApiBase()` 和 `localStorage.getItem('token')`。”

### Finding 2

- [严重度] CRITICAL
- 位置：`docs/onboarding/后端篇.md:102`、`:112`、`:260`，原话摘录：`EngineFlags 只有 4 个开关`；`Java 没有 JavaEngine 开关`；`EngineFlags 无 JavaEngine 字段`
- 问题：源码已经有 `JavaEngine` 字段，`cmd/worker/main.go` 也从 `cfg.Worker.JavaEngine` 注入，`Resolve` 会在 Java + `JavaEngine` 时路由到 `java-jdt`。文档的纠偏结论已经反向漂移，会误导 Java 引擎排查。
- 源码证据：
  - `pkg/analyzer/router.go:4`：`type EngineFlags struct {`
  - `pkg/analyzer/router.go:5`：`JavaEngine       bool`
  - `pkg/analyzer/router.go:19`：`if projectLang == LanguageJava && flags.JavaEngineSoot {`
  - `pkg/analyzer/router.go:24`：`if projectLang == LanguageJava && flags.JavaEngine {`
  - `pkg/analyzer/router.go:25`：`if a, err := registry.Get("java-jdt"); err == nil {`
  - `cmd/worker/main.go:91`：`engineFlags := analyzer.EngineFlags{`
  - `cmd/worker/main.go:92`：`JavaEngine:       cfg.Worker.JavaEngine,`
  - `internal/config/config.go:183`：`JavaEngine                 bool          ` + "`env:\"CS_JAVA_ENGINE\" envDefault:\"false\"`"
- 建议修正：改为“`EngineFlags` 当前有 5 个开关：`JavaEngine` / `JavaEngineSoot` / `RustEngine` / `TypescriptEngine` / `JoernEngine`。Java 默认仍可走 registry 默认分析器；显式 `JavaEngine` 路由 `java-jdt`，`JavaEngineSoot` 优先路由 `java-sootup`。”

## MAJOR

### Finding 3

- [严重度] MAJOR
- 位置：`docs/onboarding/后端篇.md:213`，原话摘录：`三路并发检索 + RRF 融合`
- 问题：`HybridRetriever.Retrieve()` 不是三路并发。源码只并发向量检索和全文检索，随后 `wg.Wait()`，图邻居扩展依赖向量结果串行执行，最后再 RRF 融合。
- 源码证据：
  - `pkg/rag/retriever.go:126`：`// 并发路径1: 向量检索`
  - `pkg/rag/retriever.go:167`：`// 并发路径2: 全文关键词检索`
  - `pkg/rag/retriever.go:197`：`wg.Wait()`
  - `pkg/rag/retriever.go:199`：`// 路径3: 图谱邻居扩展（依赖向量结果）`
  - `pkg/rag/retriever.go:207`：`neighbors, err := r.neo4jClient.GetNeighborEntities(ctx, projectID, topEntityIDs)`
  - `pkg/rag/retriever.go:241`：`fused := RRFFuse3(vectorResults, keywordResults, graphResults)`
- 建议修正：改为“两路并发（vector + fulltext）后，基于 vector top 实体做图邻居扩展，再三路 RRF 融合。”

### Finding 4

- [严重度] MAJOR
- 位置：`docs/onboarding/后端篇.md:48`，原话摘录：`EmbeddingConfig.Dimensions 受 pgvector 限制（项目记忆里钉死 1024）`
- 问题：源码默认值是 1536，并且校验范围是 1..16000；没有“钉死 1024”的代码约束。
- 源码证据：
  - `internal/config/config.go:56`：`// EmbeddingConfig holds embedding provider settings for RAG.`
  - `internal/config/config.go:62`：`Dimensions int    ` + "`env:\"EMBEDDING_DIMENSIONS\" envDefault:\"1536\"`"
  - `internal/config/config.go:65`：`// Validate ensures Dimensions is a sane pgvector column width.`
  - `internal/config/config.go:68`：`if c.Dimensions < 1 || c.Dimensions > 16000 {`
- 建议修正：改为“`EmbeddingConfig.Dimensions` 默认 1536，代码校验范围 1..16000；如果部署记忆要求 1024，应在部署文档或 env 配置中另行说明，不能写成源码事实。”

### Finding 5

- [严重度] MAJOR
- 位置：`docs/onboarding/README.md:10`，原话摘录：`本地以 docker compose 一键拉起 21 个服务`
- 问题：`deployments/docker-compose.yml` 当前服务数是 26，不是 21。
- 源码证据：
  - `deployments/docker-compose.yml` 经只读 awk 核计的服务清单为 26 个：`postgres`、`neo4j`、`minio`、`minio-init`、`redis`、`memory-init`、`server`、`decompiler`、`hocuspocus`、`worker`、`worker-java-runtime`、`worker-rust-runtime`、`worker-c-runtime`、`worker-cpp-runtime`、`worker-python-runtime`、`worker-ts-runtime`、`generation-worker`、`frontend`、`cli`、`prometheus`、`grafana`、`plantuml-server`、`d2-renderer`、`mermaid-renderer`、`codescalpel`、`render-internal`
  - `README.md:76` 也写着：`完整 21 个 compose 服务清单见 deployments/docker-compose.yml`，同样漂移。
- 建议修正：改为“本地默认 compose 当前包含 26 个服务”，或避免硬编码数量，写“完整服务清单见 `deployments/docker-compose.yml`”。

### Finding 6

- [严重度] MAJOR
- 位置：`docs/onboarding/前端篇.md:67`，原话摘录：`进入时 useAuthStore.checkAuth()，已登录跳 /codesets，未登录跳 /login`
- 问题：首页没有自动 `router.push` 或 `redirect`。源码只调用 `checkAuth()`，再根据 `isAuthenticated` 设置主按钮链接；页面本身仍渲染营销首页。
- 源码证据：
  - `web/app/src/app/page.tsx:30`：`useEffect(() => {`
  - `web/app/src/app/page.tsx:31`：`void checkAuth()`
  - `web/app/src/app/page.tsx:34`：`const primaryHref = isAuthenticated ? '/codesets' : '/login'`
  - `web/app/src/app/page.tsx:107`：`<Button size="lg" asChild>`
  - `web/app/src/app/page.tsx:108`：`<Link href={primaryHref}>`
- 建议修正：改为“首页会调用 `checkAuth()` 并把主 CTA 指向 `/codesets` 或 `/login`；不会自动重定向。”

### Finding 7

- [严重度] MAJOR
- 位置：`docs/onboarding/前端篇.md:143`，原话摘录：`按命名空间组织（18+ 个）：auth / projects / upload / files / graph / space / analysis / qa / advisor / agent / documents / diagrams / diagramParadigms / composer / docCreation / market / studio / skills / profile / observability`
- 问题：列出的命名空间与 `api` 对象不完全一致。源码中没有顶层 `analysis`、`qa`、`diagrams`、`skills`；`analysis` 和 `qa` 在 `api.graph` 下，图集命名空间是 `diagramSets`，技能接口在 `api.agent` 下。源码还存在文档没列的 `jobs`、`docCollections`、`generation`、`artifacts`、`workspace`、`diagramParadigmBinding` 等顶层命名空间。
- 源码证据：
  - `web/app/src/lib/api.ts:2028`：`export const api = {`
  - `web/app/src/lib/api.ts:2102`：`jobs: {`
  - `web/app/src/lib/api.ts:2115`：`graph: {`
  - `web/app/src/lib/api.ts:2259`：`analysis: {`（嵌套在 `graph` 内）
  - `web/app/src/lib/api.ts:2557`：`diagramSets: {`
  - `web/app/src/lib/api.ts:2629`：`docCollections: {`
  - `web/app/src/lib/api.ts:3122`：`artifacts: {`
  - `web/app/src/lib/api.ts:3195`：`workspace: {`
  - `web/app/src/lib/api.ts:3211`：`agent: {`
  - `web/app/src/lib/api.ts:3586`：`diagramParadigmBinding: {`
- 建议修正：按真实 `api` 对象重列命名空间：`auth` / `projects` / `upload` / `jobs` / `graph`（含 `qa`、`analysis`）/ `files` / `space` / `observability` / `studio` / `market` / `diagramSets` / `docCollections` / `documents` / `docCreation` / `generation` / `artifacts` / `profile` / `workspace` / `agent`（含 skills）/ `advisor` / `diagramParadigms` / `diagramParadigmBinding` / `composer`。

### Finding 8

- [严重度] MAJOR
- 位置：`docs/onboarding/后端篇.md:224`，原话摘录：`配置：README 的 DRAW_AI_BASE_URL / DRAW_AI_MODEL / DRAW_AI_API_KEY`
- 问题：`README.md` 确实还写了 `DRAW_AI_*`，但后端配置源码并没有这些 env 字段。真实配置在 `GenerationConfig` / provider 字段中，例如 `GENERATION_DEFAULT_MODEL`、`DEEPSEEK_*`、`PROVIDER_*`、`CUSTOM_LLM_*`、`AGENT_*_PROVIDER`。
- 源码证据：
  - `README.md:176`：`# Draw V3 / Agent / Skills 用到的 OpenAI 兼容服务`
  - `README.md:177`：`DRAW_AI_BASE_URL=https://api.deepseek.com`
  - `internal/config/config.go:79`：`// GenerationConfig holds generation provider defaults and secret wiring.`
  - `internal/config/config.go:82`：`DefaultProvider     string        ` + "`env:\"GENERATION_DEFAULT_PROVIDER\" envDefault:\"auto\"`"
  - `internal/config/config.go:83`：`DefaultModel        string        ` + "`env:\"GENERATION_DEFAULT_MODEL\" envDefault:\"deepseek-chat\"`"
  - `internal/config/config.go:84`：`DeepSeekBaseURL     string        ` + "`env:\"DEEPSEEK_BASE_URL\" envDefault:\"https://api.deepseek.com\"`"
  - `internal/config/config.go:92`：`OpenAIAPIKey  string ` + "`env:\"PROVIDER_OPENAI_API_KEY\" envDefault:\"\"`"
  - `internal/config/config.go:113`：`CustomLLMName    string ` + "`env:\"CUSTOM_LLM_NAME\" envDefault:\"\"`"
- 建议修正：后端篇应以 `internal/config/config.go` 为准，写 `GENERATION_*` / `DEEPSEEK_*` / `PROVIDER_*` / `CUSTOM_LLM_*`；可另加注“README 的 `DRAW_AI_*` 片段疑似旧文档，需同步更新”。

### Finding 9

- [严重度] MAJOR
- 位置：`docs/onboarding/后端篇.md:154`、`:172`，原话摘录：`graph ... 30+ 分析端点`；`graph 模块的 analysis 端点 ...`
- 问题：`graph` 模块总路由确实超过 30 个，但 `analysis` 子组注册的是 21 个端点，不是“30+ 分析端点”。如果文档意思是 graph 模块总端点数，应避免把“analysis 端点”写成 30+。
- 源码证据：
  - `pkg/api/graph/handler.go:634`：`analysis := projects.Group("/:id/graph/analysis")`
  - `pkg/api/graph/handler.go:637` 到 `:674` 注册了 21 个 `analysis.GET(...)`：`packages`、`package-contents`、`entity`、`file-declarations`、`imports`、`transitive-deps`、`circular-deps`、`callers`、`callees`、`call-path`、`call-hotspots`、`impact`、`implementations`、`interfaces-of`、`field-access`、`write-conflicts`、`complexity`、`dead-code`、`coupling`、`goroutines`、`snapshots`、`snapshots/diff`
  - `pkg/api/graph/handler.go:619` 到 `:681` 显示 graph 模块还包括非 analysis 的 graph/query/qa/catalog/insights/bookmarks 等端点。
- 建议修正：改为“graph 模块总端点 30+；其中 `/graph/analysis` 子组当前 21 个 GET 端点。”

### Finding 10

- [严重度] MAJOR
- 位置：`docs/onboarding/前端篇.md:101`，原话摘录：`graph-templates /graph-templates ⤳ /diagram-sets | 已并入图集（M5 融合），保留 30 天兼容 banner`
- 问题：源码没有兼容 banner；页面直接 server-side `redirect('/diagram-sets')`。`analysis-templates` 同理直接重定向到 `/skills`。
- 源码证据：
  - `web/app/src/app/(dashboard)/graph-templates/page.tsx:1`：`/** /graph-templates —— Deprecated route.`
  - `web/app/src/app/(dashboard)/graph-templates/page.tsx:8`：`import { redirect } from 'next/navigation'`
  - `web/app/src/app/(dashboard)/graph-templates/page.tsx:11`：`redirect('/diagram-sets')`
  - `web/app/src/app/(dashboard)/analysis-templates/page.tsx:6`：`redirect('/skills')`
- 建议修正：删除“banner”表述，改为“旧路由保留为立即重定向；`graph-templates` 代码注释提到冷却 30 天后删除。”

## MINOR

### Finding 11

- [严重度] MINOR
- 位置：`docs/onboarding/前端篇.md:25`、`:82`、`:177`，原话摘录：`React Flow v2`
- 问题：当前依赖是 `@xyflow/react` `^12.10.2`。源码注释中把默认引擎叫 “V2 GraphPage”，但这不是 React Flow 的版本号。写“React Flow v2”容易被读成依赖版本 2。
- 源码证据：
  - `web/app/package.json:61`：`"@xyflow/react": "^12.10.2",`
  - `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx:6`：`//   - 默认: V2 React Flow + LayerTabs + Container 折叠展开（_v2/）`
  - `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/components/V2GraphView.tsx:14`：`ReactFlow,`
- 建议修正：改为“React Flow（`@xyflow/react` 12.x，项目内称 V2 图谱引擎）+ G6 legacy”。

### Finding 12

- [严重度] MINOR
- 位置：`docs/onboarding/前端篇.md:46`、`:162`，原话摘录：`components/ ← 18 个子目录`；`业务组件分 18 个目录`
- 问题：`src/components/` 当前实际 17 个一级子目录。
- 源码证据：
  - `web/app/src/components/` 一级子目录核计为 17 个：`advisor`、`agent`、`cody`、`composer`、`decor`、`diagram-paradigm`、`doc-collection`、`doc-workbench`、`file-browser`、`graph-renderer`、`kg-graph`、`layout`、`market`、`skills`、`tasks`、`ui`、`workbench`
- 建议修正：改为“17 个一级子目录”，或不写固定数量。

### Finding 13

- [严重度] MINOR
- 位置：`docs/onboarding/前端篇.md:51`、`:189`，原话摘录：`styles/ ← 全局 CSS + markdown 主题`；`CSS：globals.css ...`
- 问题：`globals.css` 不在 `src/styles/`，而在 `src/app/globals.css`。`src/styles/` 主要存 markdown 主题相关 CSS。
- 源码证据：
  - `web/app/src/app/layout.tsx:17`：`import './globals.css'`
  - `web/app/src/app/layout.tsx:18`：`import '@/styles/obsidian-things-scoped.css'`
  - `web/app/src/app/layout.tsx:20`：`import '@/styles/markdown-kai-font.css'`
- 建议修正：目录图改为“`app/globals.css` 为全局 CSS；`styles/` 存 markdown 主题 CSS”。

### Finding 14

- [严重度] MINOR
- 位置：`docs/onboarding/前端篇.md:207`，原话摘录：`16 个用例覆盖`
- 问题：如果“用例”指 test case，这个断言无法从文件数直接推出；当前可用源码稳定核实的是 16 个测试文件。文档列举的覆盖面基本属实，但建议把“用例”改为“测试文件”，避免读者误解为 16 个 `it/test`。
- 源码证据：
  - `web/app/src/__tests__/` 只读核计为 16 个测试文件。
  - `web/app/vitest.config.ts:7`：`test: {`
  - `web/app/vitest.config.ts:8`：`environment: 'jsdom',`
  - `web/app/vitest.config.ts:9`：`globals: true,`
  - `web/app/vitest.config.ts:10`：`setupFiles: [],`
- 建议修正：改为“16 个测试文件覆盖 ...”。

## NIT / UNVERIFIABLE

### Finding 15

- [严重度] NIT / UNVERIFIABLE
- 位置：`docs/onboarding/前端篇.md:137`、`:192`，原话摘录：`部署陷阱（见项目记忆）`；`背景：UI 正在升级到 HF 级商业审美 ... 见项目记忆 feat/ui-premium`
- 问题：这些属于“项目记忆/背景说明”，不是源码事实。`NEXT_PUBLIC_API_URL` build-time inline 可由 Next 配置和前端代码部分支撑，但“隔离栈不传 build arg 会打主栈”与“feat/ui-premium 项目记忆”无法仅凭当前源码证实或证伪。
- 源码证据：
  - `web/app/next.config.js:19`：`env: {`
  - `web/app/next.config.js:20`：`NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080',`
  - `web/app/src/lib/api.ts:5`：`const RAW_API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';`
- 建议修正：保留时明确标注为“部署经验/项目记忆，不是代码契约”；或移到“注意事项”而非“已核实源码事实”。

### Finding 16

- [严重度] NIT / UNVERIFIABLE
- 位置：`docs/onboarding/后端篇.md:51`，原话摘录：`AutoMigrate 卡死多半是被锁——先查 pg_stat_activity ...`
- 问题：这是运维经验，不能通过源码直接证伪或证实。作为提醒可以保留，但不应标成“源码核对结论”。
- 源码证据：源码只能证实启动确实调用 `AutoMigrate`：
  - `cmd/server/main.go:119`：`// Auto-migrate database schema`
  - `cmd/server/main.go:120`：`if err := db.AutoMigrate(`
- 建议修正：标注为“部署经验”，并附对应 runbook/事故文档链接；否则从“已核对”段落移出。

### Finding 17

- [严重度] NIT / UNVERIFIABLE
- 位置：`docs/onboarding/后端篇.md:124`，原话摘录：`项目记忆里 Go 实测约 23 类、跨语言 baseline 约 17 类`
- 问题：proto 枚举数量可由源码核实，但“实测约 23/17”需要测试数据、指标或报告支撑，当前仅凭源码无法确认。
- 源码证据：
  - `proto/ir/v1/analysis.proto:98`：`enum EdgeType {`
  - `proto/ir/v1/analysis.proto:99`：`EDGE_TYPE_UNSPECIFIED = 0;`
  - `proto/ir/v1/analysis.proto:132`：`EDGE_TYPE_OVERRIDES = 33;`
- 建议修正：若保留实测数字，应附测试报告路径；否则写“实际产出种类需看 analyzer 实现和实测数据”。

### Finding 18

- [严重度] NIT
- 位置：`docs/onboarding/前端篇.md:234`、`docs/onboarding/后端篇.md:267`、`docs/onboarding/README.md:32`，原话摘录：`</content>`
- 问题：三份文档末尾都有裸 `</content>`，不像 Markdown 内容的一部分，疑似生成残留。它不是源码事实错误，但会降低文档观感。
- 源码证据：
  - `docs/onboarding/前端篇.md:234`：`</content>`
  - `docs/onboarding/后端篇.md:267`：`</content>`
  - `docs/onboarding/README.md:32`：`</content>`
- 建议修正：删除这些残留标签。

## 已核实属实的关键断言清单

- 前端依赖与工程底座属实：Next.js 14、React 18、Zustand 5、TanStack React Query 5、Tailwind 3、Radix、motion、Monaco、Plate、G6、mermaid、Sonner、Vitest/jsdom 均在 `web/app/package.json:14` 到 `:112` 可核到；`@` alias 在 `web/app/tsconfig.json` 的 `paths` 中。
- 根 layout 字体与样式链路属实：`web/app/src/app/layout.tsx:2` 到 `:20` 导入 Source Sans Pro、Noto Sans SC、Maple Mono、LXGW WenKai、`globals.css`、Obsidian 主题、楷体覆盖，并在 `:23` 引入 `Providers`。
- `Providers` 配置属实：`web/app/src/app/providers.tsx:11` 到 `:15` 设置 React Query `staleTime: 60 * 1000`、`retry: 1`；`:20` 到 `:25` 包含 `QueryClientProvider`、`I18nProvider`、`TooltipProvider`、`Toaster`。
- Dashboard 外壳 Auth 守卫、沉浸布局与全局 Cody 属实：`web/app/src/app/(dashboard)/layout.tsx:22` 到 `:40` 调 `checkAuth()` 并未登录推 `/login`；`:52` 到 `:56` 挂 `ImmersiveProvider`、`ImmersiveLayout`、`<Cody />`。
- 前端 `src/stores/` 只有 4 个 store 属实：`useAuthStore.ts`、`useAdvisorStore.ts`、`useCodyPageContextStore.ts`、`useTaskStore.ts`；`useFileBrowserStore` 确实在 `components/file-browser/use-file-browser-store.ts`。
- Auth token 显式写入和读取属实：`useAuthStore.ts:30`、`:51` 写 `localStorage.setItem('token', ...)`；`:74` 读 token；`api.ts:1973`、`:1981` 注入 Bearer。
- `api.ts` 约 4000 行属实：当前 `wc -l` 为 3992 行；`useAdvisorStore.ts` 和 `useTaskStore.ts` 约 22KB 也属实（分别 22221、22433 bytes）。
- Composer 作为共享输入组件属实：`components/composer/Composer.tsx:21` 到 `:33` 说明结构化 @/命令；Cody、Draw、Code Agent、Doc Workbench 都 import/use 了 `@/components/composer`，例如 `Cody.tsx:29`、`AIChat.tsx:20`、`codesets/[id]/agent/page.tsx:44`、`DocAiRail.tsx:20`。
- Cody 四形态和动作桥属实：`useAdvisorStore.ts:10` 定义 `inline | bar | panel | fullscreen`；`Cody.tsx:6` 到 `:13` 描述单一 overlay 与四形态；`Cody.tsx:203` 到 `:218` 执行白名单导航动作。
- 图谱双引擎 dispatcher 属实：`codesets/[id]/graph/page.tsx:17` 到 `:23` 解析 `?engine=g6|rf`；`:27` 到 `:33` 对 V2/G6 两套页面 `dynamic(..., ssr:false)`。
- 后端入口清单主要属实：`cmd/server`、`worker`、`cli`、`mcp`、`healthcheck`、`ir-inspect`、`bench-neo4j`、`bench-worker`、`spike-jdt`、`spike-rust` 均有 `main.go`；`cmd/sootup-worker` 无 `main.go`。
- `internal/models/` 当前 38 个 Go 文件属实，且 `Message` 确实定义在 `internal/models/conversation.go:58`。
- 队列常量与 SKIP LOCKED 属实：`pkg/queue/postgres_queue.go:24` 为 `MaxAttempts = 3`，`:26` 为 `LockTimeout = 10 * time.Minute`，`:47` 到 `:55` 使用 `FOR UPDATE SKIP LOCKED`。
- worker 心跳 30s、过期恢复、池化伸缩属实：`pkg/worker/worker.go:36` 为 `HeartbeatInterval = 30 * time.Second`；`:266` 调 `RecoverStaleJobs`；`:427` 起有 `reconcilePool`。
- IR 枚举数量属实：`proto/ir/v1/analysis.proto:49` 到 `:69` 有 18 种 `NodeType` 加 `UNSPECIFIED`；`:98` 到 `:133` 有 33 种 `EdgeType` 加 `UNSPECIFIED`。
- API 顶层健康路由和主组属实：`pkg/api/router.go:498` `/health`，`:499` `/ready`，`:502` `/metrics`，`:505` `Group("/api/v1")`。
- CORS `AllowCredentials: false` 属实：`pkg/api/middleware/cors.go:27`；鉴权 Bearer 与 OptionalAuth 属实：`pkg/api/middleware/auth.go:29`、`:57`、`:80` 到 `:84`。
- Agent 三模式选择属实：`pkg/agent/loop.go:434` 到 `:439` 依次选择 streaming native tool-use、native tool-use、planner fallback。
- Agent 压缩策略和 contextmanager 子包属实：`pkg/agent/compact_micro.go:42` 定义 `MicroCompactStrategy`；`pkg/agent/compact.go:19`、`:50`、`:106` 定义 `SnipStrategy`、`TruncateStrategy`、`SummarizeStrategy`；`pkg/agent/contextmanager/` 下有 `contextmanager.go`、`compact.go`、`cache.go` 及测试。
- 后端路由注册图谱大体属实：`pkg/api/router.go:646` 到 `:684` 注册 auth/project/job/observability/upload/graph/files/diagramset/diagramparadigm/studio/market/label/drawchat/doccollection/doccreation/generation/profile/artifact/space/workspace；`:920` 注册 agent，`:933` 注册 advisor。
