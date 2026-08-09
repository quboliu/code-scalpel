# Image Gen Prompt：Gin API 图中文版

Use case: text-localization
Asset type: localized technical infographic for a Chinese backend interview study guide
Input image: Image 1 is the edit target and immutable visual/source-of-truth reference.

Primary request: Localize explanatory copy into Simplified Chinese while preserving this exact diagram. Keep canvas, layout, cards, icons, G/P/M symbols, arrows, dashed lines, colors, grouping, numbers, and hierarchy unchanged. Change no runtime relationship.

Replace only these strings, verbatim:

- `GIN API · REQUEST & GOROUTINE MODEL` → `GIN API · 请求与 goroutine 模型`
- `Gin API process` → `Gin API 进程`
- `REST response` → `REST 响应`
- `SSE · long-lived until disconnect` → `SSE · 长连接，直至断开`
- `bootstrap → start background tasks → wait signal` → `bootstrap → 启动 background tasks → 等待 signal`
- `background goroutines` → `后台 goroutines`
- `graph prewarm` → `graph 预热`
- `PG LISTEN cache invalidation` → `PG LISTEN cache 失效`
- `shared clients / pools` → `共享 clients / pools`
- `request flow` → `请求流`
- `background (API-owned) goroutines` → `后台（API 持有）goroutines`
- `long-lived (SSE) path` → `长连接（SSE）路径`
- `Go runtime-managed behavior` → `Go runtime 管理的行为`
- `API request path (project-owned)` → `API 请求路径（项目持有）`
- `API background (project-owned)` → `API 后台任务（项目持有）`
- `Go runtime (not API-owned)` → `Go runtime（非 API 持有）`
- `Go runtime · G scheduled on P / M` → `Go runtime · G 调度到 P / M`
- `netpoll parks network wait` → `netpoll 挂起 network wait`
- `current Compose: generation runs in Generation Worker` → `当前 Compose：generation 在 Generation Worker 中运行`

Critical invariants: Keep all unlisted text verbatim, especially `Caddy / Next BFF`, `TCP listener`, `:8080`, `net/http connection / stream goroutine`, `Gin Engine`, `global middleware`, `route middleware`, `handler → service`, `same handler goroutine`, `main goroutine`, `HTTP server goroutine`, `ListenAndServe`, `diagram runner`, `thumbnail runner`, `paradigm dispatcher`, `routine scheduler`, `PostgreSQL pool`, `max open 100`, `Neo4j`, `Redis`, `MinIO`, `HTTP providers`, `G`, `P`, `M`, `SSE`, `API`, `Go runtime`, `netpoll`, `network wait`, `Compose`, `generation`, `Generation Worker`.

Avoid: moving any line or card, converting terminology into Chinese, changing G/P/M counts, adding connections, changing process ownership, extra text, watermark.
