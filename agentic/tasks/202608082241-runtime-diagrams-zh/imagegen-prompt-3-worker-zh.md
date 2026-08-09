# Image Gen Prompt：Analysis Worker 图中文版

Use case: text-localization
Asset type: localized technical infographic for a Chinese backend interview study guide
Input image: Image 1 is the edit target and immutable visual/source-of-truth reference.

Primary request: Produce a Simplified Chinese explanatory-text version of this exact diagram. Preserve canvas, topology, all boxes, icons, arrows, dashed boundaries, lane count, colors, numeric values, formulas, database relationships, and execution order. Translate only the approved explanatory strings.

Replace only these strings, verbatim:

- `ANALYSIS WORKER · CONCURRENCY & JOB EXECUTION` → `ANALYSIS WORKER · 并发与 Job 执行`
- `one Analysis Worker container` → `一个 Analysis Worker 容器`
- `worker · Go process` → `worker · Go 进程`
- `control goroutines` → `控制 goroutines`
- `stale-job recovery · 1 min` → `过期 Job 恢复 · 1 min`
- `current Compose: Go / TypeScript 1..2; others 1` → `当前 Compose：Go / TypeScript 1..2；其他为 1`
- `target = clamp(pending + busy, min, max)` must remain exactly unchanged
- `Autoscale controls only workerLoop goroutine count, never container count.` → `Autoscale 只控制 workerLoop goroutine 数量，不改变容器数量。`
- `workerLoop goroutine pool` → `workerLoop goroutine 池`
- `N = min..max (configured)` → `N = min..max（配置值）`
- `idle wait: NOTIFY or 30s fallback` → `空闲等待：NOTIFY 或 30s 兜底`
- `each claims at most one job at a time` → `每次最多 claim 一个 Job`
- `one claimed-job execution lane` → `单个已 claim Job 的执行通道`
- `download source · MinIO` → `下载源码 · MinIO`
- `transient subprocess` → `瞬态 subprocess`
- `language engine · optional child process` → `language engine · 可选 child process`
- `validate → Neo4j write` → `校验 → 写入 Neo4j`
- `success →` → `success →`
- `cache invalidation` → `cache 失效`
- `failure →` → `failure →`
- `pending retry · max 3 attempts` → `pending 重试 · 最多 3 attempts`
- `goroutine (in-process)` → `goroutine（进程内）`
- `OS subprocess (transient)` → `OS subprocess（瞬态）`
- `execution / data flow` → `执行／数据流`

Critical invariants: Keep all unlisted text verbatim, especially `Analysis Worker`, `worker`, `Go`, `goroutine`, `metrics HTTP server`, `PG LISTEN / NOTIFY listener`, `autoscale loop`, `Compose`, `Go / TypeScript`, `clamp(pending + busy, min, max)`, `workerLoop`, `N`, `NOTIFY`, `claim`, `Job`, `BEGIN`, `SELECT ... FOR UPDATE SKIP LOCKED`, `status=processing`, `attempts+1`, `heartbeat goroutine`, `30s`, `analyze-runner`, `subprocess`, `language engine`, `child process`, `protobuf IR`, `Neo4j`, `success`, `MarkSuccess`, `cache`, `failure`, `pending`, `attempts`, `MinIO / S3`, `PostgreSQL`, `OS subprocess`.

Avoid: changing lane count, moving the autoscale arrow, changing any formula or interval, changing success/failure branches, changing storage arrows, extra words, watermark.
