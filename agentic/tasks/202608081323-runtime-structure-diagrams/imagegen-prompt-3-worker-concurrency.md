# Image Gen Prompt 3：Analysis Worker 并发结构

```text
Use case: infographic-diagram
Asset type: technical interview runtime and job lifecycle infographic
Primary request: create a precise concurrency and subprocess execution diagram for one Code Scalpel Analysis Worker container.
Scene/backdrop: white background, one large Worker process boundary, subtle blue and violet sections
Style/medium: polished vector-like backend systems infographic, crisp typography, blue request arrows, violet goroutine cards, orange subprocess cards, green success and red retry endpoints
Composition/framing: 3:2 landscape. Control goroutines on top, autoscaled workerLoop pool in the center, one claimed-job execution lane across the bottom.
Title (verbatim): "ANALYSIS WORKER · CONCURRENCY & JOB EXECUTION"
Required text (verbatim):
"one Analysis Worker container"
"worker · Go process"
"control goroutines"
"metrics HTTP server"
"PG LISTEN / NOTIFY listener"
"stale-job recovery · 1 min"
"autoscale loop"
"workerLoop goroutine pool"
"current Compose: Go / TypeScript 1..2; others 1"
"target = clamp(pending + busy, min, max)"
"wait: NOTIFY or 30s fallback"
"BEGIN"
"SELECT ... FOR UPDATE SKIP LOCKED"
"status=processing · attempts+1"
"heartbeat goroutine · 30s"
"download source · MinIO"
"analyze-runner · transient subprocess"
"language engine · optional child process"
"protobuf IR"
"validate → Neo4j write"
"success → MarkSuccess + cache invalidation"
"failure → pending retry · max 3 attempts"
"PostgreSQL"
"MinIO / S3"
"Neo4j"
Required topology:
- One Go worker process contains four control goroutine groups and N workerLoop goroutines.
- Each workerLoop independently claims at most one job through a short PostgreSQL transaction using SKIP LOCKED.
- After claim, start one heartbeat goroutine for that job.
- The execution lane is MinIO source download, transient analyze-runner child process, optional language engine child, protobuf IR returned to the worker, validation and Neo4j write, then status success or retry in PostgreSQL.
- The language engine child must be inside analyze-runner, not beside the Worker.
- Autoscale controls only workerLoop goroutine count, never container count.
Constraints: exact labels; arrows must form one unambiguous lifecycle; distinguish goroutine cards from OS subprocess cards; no fixed global worker count; no logos; no watermark
Avoid: API process; Generation Worker; remote language runtime services; message broker; Redis queue; direct browser calls; analyze-runner as permanent process; heartbeat before claim; success before graph write
```
