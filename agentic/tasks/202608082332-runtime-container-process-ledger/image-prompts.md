# 最终图片 Prompt

task-id：`202608082332-runtime-container-process-ledger`

生成方式：内置 Image Gen。前两节记录原始总账图的生成 Prompt；后六节记录本轮基于原图进行术语校正时实际使用的编辑 Prompt。两张早期淘汰稿不属于交付物。

## 运行时总账

```text
Create a polished Chinese technical architecture infographic as a 3:2 landscape raster image, 1536x1024. Light warm-white background, restrained navy/teal/orange palette, crisp flat vector-like diagram, high information density but generous spacing, enterprise architecture document style. NO logos, NO decorative illustrations, NO dark background, NO 3D, NO source code. All explanatory text is Simplified Chinese; keep exact professional identifiers and process names in English/monospace.

Exact title:
“Code Scalpel 运行时总账｜容器、程序与常驻进程”

Subtitle:
“源码与 Compose 核对版 · 默认运行栈”

At the top place four large metric cards with EXACT text:
1. “28 个 Compose service 定义” / small: “27 default + 1 optional CLI”
2. “24 个常驻容器” / small: “另有 3 个 one-shot init”
3. “6 种项目自建 native binary” / small: “不是镜像内所有第三方程序”
4. “32 个最小常驻 OS process” / small: “瞬时进程数会动态变化”

Below, use three outlined deployment-boundary columns. Each container must be a separate rounded card. Never imply multiple listed containers share one OS process.

Column A heading: “Edge Compose｜1 container”
Card: “codescalpel-edge” then “caddy ×1” then small “单一浏览器入口”

Column B heading: “Frontend Compose｜2 containers”
Card 1: “codescalpel-frontend” / “node server.js ×1”
Card 2: “codescalpel-frontend-drawio” / “Java / Tomcat ×1”

Column C is wider, heading: “Backend Compose｜21 常驻 containers”
Inside arrange five neat groups:
A. “入口与协同”
- “codescalpel-server” / “server ×1”
- “codescalpel-hocuspocus” / “npm → node ×2”
B. “后台计算”
- one compact card: “Analysis Worker ×8 containers” / “worker ×1 each”
- “Generation Worker ×1 container” / “worker ×1”
C. “数据基础设施”
- “PostgreSQL” / “postmaster + background = 6” / small “+ dynamic client backends”
- “Neo4j” / “tini → Java ×2”
- “Redis” / “redis-server ×1”
- “MinIO” / “minio ×1”
D. “工具与渲染”
- “Decompiler” / “Java server ×1”
- “D2 Renderer” / “d2-renderer ×1”
- “Mermaid Renderer” / “node server.js ×1”
- “PlantUML” / “shell → Java ×2”
E. “可观测性”
- “Prometheus ×1”
- “Grafana ×1”

At bottom, a pale dashed rail titled “不计入 24 个常驻容器”:
- “minio-init · memory-init · observability-init｜run once then exit”
- “cli｜optional profile｜code-scalpel｜当前未运行”

Add a bottom-right callout with exact Chinese:
“关键：容器之间没有 OS 父子关系；Docker/Compose 分别拉起每个 container PID 1。”

Use arrows only inside cards where exact parent-child is shown: npm→node, tini→Java, shell→Java. Do not draw network arrows. Every metric and count above must be legible and exact.
```

## 启动关系与服务关系双总账

```text
Create a polished Chinese technical architecture infographic as a 3:2 landscape raster image, 1536x1024. Light warm-white background, crisp flat vector-like enterprise documentation style, navy/teal/orange palette. NO network topology spaghetti, NO crossing connector lines, NO logos, NO dark background, NO 3D. All explanatory text in Simplified Chinese; keep exact process names, protocols, and identifiers in English/monospace.

Exact title:
“Code Scalpel｜启动关系与服务关系双总账”
Subtitle:
“左边回答谁拉起谁；右边回答谁向谁服务”

Use two equal vertical panels made of table-like rows. Arrows appear ONLY inside each row as text “→”, never connect across rows.

LEFT PANEL heading:
“A. 真实启动关系｜process parent-child”
Columns: “启动者” | “被启动者” | “发生条件 / 含义”
Rows with EXACT content:
1. “Docker Engine / Compose” | “各 container 的 PID 1” | “分别启动；容器之间无 OS 父子关系”
2. “frontend entrypoint.sh” | “exec node server.js” | “exec 替换 shell；常驻进程总数仍为 1”
3. “npm start” | “node index.js” | “Hocuspocus；父子进程总数为 2”
4. “worker” | “analyze-runner” | “Analysis Job 执行期间；瞬态子进程”
5. “analyze-runner” | “Java / Node / Joern” | “按语言引擎条件启动”
6. “worker” | “Node layout-forcemap” | “分析成功后的布局阶段；条件启动”
7. “renderer / tool server” | “d2 / mmdc + Chromium / CFR JVM” | “渲染或反编译请求期间”
8. “PostgreSQL postmaster” | “5 background + N client backends” | “background 常驻；client 数动态变化”
At bottom of left panel, a strong orange warning:
“没有这条关系：Gin API → 启动 Worker”
Small line:
“API 只写 Job；Worker 早已由 Compose 独立拉起。”

RIGHT PANEL heading:
“B. 跨容器服务关系｜caller → callee”
Columns: “调用方” | “被调用方” | “用途”
Rows with EXACT content:
1. “Browser” | “Edge / Caddy” | “单一同源入口”
2. “Edge / Caddy” | “Frontend · Gin API · Hocuspocus” | “按 /、/api/v1、/collab 路由”
3. “Frontend / Next.js” | “Gin API · Draw.io · PlantUML” | “BFF、rewrite、render proxy”
4. “Hocuspocus” | “Gin API” | “YDoc snapshot callback”
5. “Gin API” | “PostgreSQL · Neo4j · Redis · MinIO” | “业务数据、图、缓存、对象”
6. “Gin API” | “Decompiler · D2 · Mermaid · PlantUML” | “工具与派生渲染”
7. “Analysis Workers ×8” | “PostgreSQL · MinIO · Neo4j” | “领 Job、读源码、写图和状态”
8. “Generation Worker ×1” | “PostgreSQL · Neo4j · MinIO · LLM providers” | “生成、artifact、hook、event”
9. “Prometheus” | “Gin API + selected Workers” | “主动 scrape /metrics”
10. “Grafana” | “Prometheus” | “查询指标并展示 dashboard”
At bottom of right panel, a teal note:
“本栏箭头只表示 HTTP / WebSocket / queue / scrape，不表示 fork。”

Across the very bottom, a highlighted exact rule:
“depends_on = startup order / readiness；不是 process parent-child。”

Make every row aligned, readable, and complete. Do not invent or omit a row.
```

## 术语校正一：当前容器级架构

源图：`01-current-container-architecture-source-verified.png`

成图：`01-current-container-architecture-core-service-source-verified.png`

```text
Edit this existing technical architecture diagram with strict fidelity. Keep the canvas size, layout, containers, arrows, counts, colors, typography hierarchy, spacing, and every other label unchanged. Make ONLY these two terminology replacements:

1. Replace “Gin API :8080” with “核心应用服务 :8080”.
2. Replace the bottom legend text “同步访问与 API 数据访问” with “同步业务访问与数据访问”.

Do not translate or alter any professional identifier, container name, protocol, port, relationship, or number. In particular preserve Gin only where it denotes the framework, and preserve HTTP, WebSocket, PostgreSQL, Redis, Neo4j, MinIO and all exact identifiers. Output a polished 1536×1024 PNG matching the source image.
```

## 术语校正二：全项目进程图（英文版）

源图：`01-runtime-process-map-source-verified.png`

成图：`01-runtime-process-map-core-service-source-verified.png`

```text
Edit the supplied architecture diagram with pixel-level structural fidelity. Keep every box, arrow, count, process path, explanatory note, color, font style, spacing, and layout unchanged. Make exactly one text replacement:

“Gin API · /app/server” → “Core App Service · /app/server”

Do not change Gin Engine or any other professional term. Do not add, remove, reconnect, or reinterpret any process relationship. Preserve the original 1536×1024 landscape format.
```

## 术语校正三：全项目进程图（中文版）

源图：`01-runtime-process-map-source-verified-zh.png`

成图：`01-runtime-process-map-core-service-source-verified-zh.png`

```text
Edit the supplied Chinese architecture diagram with strict visual fidelity. Keep the diagram structure, all arrows, counts, process paths, professional terminology, colors, typography, spacing, and canvas unchanged. Make exactly one text replacement:

“Gin API · /app/server” → “核心应用服务 · /app/server”

Do not alter any other label or relationship. Preserve the 1536×1024 landscape format.
```

## 术语校正四：核心应用服务 goroutine 模型（英文版）

源图：`01-gin-api-goroutine-model-source-verified.png`

成图：`01-core-application-service-goroutine-model-source-verified.png`

```text
Edit this existing technical diagram without changing its architecture, arrows, box positions, counts, colors, spacing, or canvas. Apply only the following terminology updates:

- Title: “GIN API · REQUEST & GOROUTINE MODEL” → “CORE APPLICATION SERVICE · REQUEST & GOROUTINE MODEL”
- Process label: “Gin API process” → “Core Application Service process”
- In the legend, replace wording that says API-owned with service-owned.
- In the legend, replace “API request path” with “HTTP request path”.

Keep “Gin Engine” exactly unchanged because it names the framework component. Keep `net/http`, Handler, Context, middleware, goroutine, `/app/server`, WebSocket/SSE and every exact technical identifier unchanged. Do not invent new relationships. Output the same 1536×1024 landscape diagram.
```

## 术语校正五：核心应用服务 goroutine 模型（中文版）

源图：`01-gin-api-goroutine-model-source-verified-zh.png`

成图：`01-core-application-service-goroutine-model-source-verified-zh.png`

```text
Edit this existing Chinese technical diagram with strict structural fidelity. Do not change any arrow, node, count, layout, color, spacing, or canvas. Apply only these terminology updates:

- 标题改为“核心应用服务 · HTTP 请求与 goroutine 模型”。
- 进程标签改为“核心应用服务进程”。
- 图例中表示 API 持有关系的说明改为“服务持有”。
- 图例中的“API 请求路径”改为“HTTP 请求路径”。

“Gin Engine”必须原样保留，因为它表示框架组件。`net/http`、Handler、Context、middleware、goroutine、`/app/server`、WebSocket/SSE 及其他专业术语全部保持不变。输出同样的 1536×1024 横版 PNG。
```

## 术语校正六：启动关系与服务关系双总账（中文版）

源图：`01-process-launch-service-ledger-source-verified-zh.png`

成图：`01-process-launch-service-ledger-core-service-source-verified-zh.png`

```text
Edit this existing Chinese ledger infographic with exact fidelity. Preserve the title, subtitle, two-panel table layout, every row, arrow direction, protocol, path, process name, count, color, spacing, and typography. Replace only occurrences where “Gin API” denotes the concrete Code Scalpel runtime role:

- Edge route target: “Frontend · Gin API · Hocuspocus” → “Frontend · 核心应用服务 · Hocuspocus”
- Frontend callees: “Gin API · Draw.io · PlantUML” → “核心应用服务 · Draw.io · PlantUML”
- Hocuspocus callee: “Gin API” → “核心应用服务”
- Both caller rows beginning with “Gin API” → begin with “核心应用服务”
- Prometheus target: “Gin API + selected Workers” → “核心应用服务 + selected Workers”
- Orange warning: “没有这条关系：Gin API → 启动 Worker” → “没有这条关系：核心应用服务 → 启动 Worker”
- Small line: “API 只写 Job；Worker 早已由 Compose 独立拉起。” → “核心应用服务只写 Job；Worker 早已由 Compose 独立拉起。”

Preserve `/api/v1`, HTTP, WebSocket, queue, scrape, process parent-child and all other professional terms because they describe real paths or protocols. Do not add or remove any row. Output the same 1536×1024 landscape PNG.
```
