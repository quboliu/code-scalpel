# Image Gen Prompt 2：Gin API 并发结构

```text
Use case: infographic-diagram
Asset type: technical interview runtime infographic embedded in a Markdown article
Primary request: create a source-backed concurrency diagram of the Code Scalpel Gin API process.
Scene/backdrop: clean white background with a large rounded Gin API process boundary, light blue runtime layers
Style/medium: polished vector-like systems diagram, crisp sans-serif, blue for request flow, teal for background goroutines, orange for long-lived paths, gray dashed outline for Go runtime-managed behavior
Composition/framing: 3:2 landscape. Left-to-right request flow across the upper half; API-owned background goroutines in the middle; Go runtime and shared clients at the bottom.
Title (verbatim): "GIN API · REQUEST & GOROUTINE MODEL"
Required text (verbatim):
"Caddy / Next BFF"
"TCP listener :8080"
"net/http connection / stream goroutine"
"Gin Engine"
"global middleware"
"route middleware"
"handler → service"
"same handler goroutine"
"REST response"
"SSE · long-lived until disconnect"
"main goroutine"
"bootstrap → start background tasks → wait signal"
"HTTP server goroutine · ListenAndServe"
"background goroutines"
"graph prewarm"
"PG LISTEN cache invalidation"
"diagram runner"
"thumbnail runner"
"paradigm dispatcher"
"routine scheduler"
"shared clients / pools"
"PostgreSQL pool · max open 100"
"Neo4j · Redis · MinIO · HTTP providers"
"Go runtime · G scheduled on P / M"
"netpoll parks network wait"
"current Compose: generation runs in Generation Worker"
Required topology:
- Requests enter TCP listener, then a gray dashed net/http connection or HTTP/2 stream goroutine, then Gin Engine, middleware chain, handler and service in the same handler goroutine.
- Split the result into ordinary REST response and an orange long-lived SSE path.
- main goroutine starts the explicit HTTP server goroutine and API background goroutines, then waits for signal.
- Background goroutines share database and network clients with request goroutines.
- Place Go runtime below all goroutines; show many G mapping through P to M, but do not imply one-to-one mapping.
- Put current Compose generation note outside the API process as an explicit exclusion.
Constraints: exact text; clear process boundary; clearly distinguish project-owned goroutines from Go runtime-managed connection/stream scheduling; no claim that middleware creates goroutines; readable at article width; no logos; no watermark
Avoid: one request always equals one new goroutine; one goroutine per middleware; one goroutine equals one OS thread; Generation Processor inside current API; Worker pool inside API; invented queues; tiny dense paragraphs
```
