# Image Gen Prompt V2｜源码账本版

Use case: infographic-diagram

Asset type: one landscape architecture infographic for a Chinese backend interview study article

Primary request: Create a new, polished system architecture infographic for Code Scalpel using only the verified topology below. Do not reuse or infer topology from any earlier image.

Canvas and style: wide landscape, bright white background, refined enterprise technical-whitepaper aesthetic, precise vector-like shapes, crisp typography, subtle light-gray and pale-blue layer panels, thin infrastructure icons, modest shadows, generous whitespace, no dark theme.

Title (verbatim): "CODE SCALPEL · 当前容器级架构"

Panels:

- "接入层 · ACCESS"
- "计算层 · COMPUTE"
- "数据层 · DATA"
- a separate right-side panel "观测旁路 · OBSERVABILITY"

Access nodes, exact text:

- "Browser"
- "Caddy Edge :8000"
- "Next.js :3000"
- "Gin API :8080"
- "Yjs / Hocuspocus :1234"

Compute nodes, exact text:

- "Analysis Workers"
- subtitle inside that node: "Go · Java · Rust · C · C++ · Python · TypeScript · Polyglot"
- "Generation Worker"
- "Renderers"
- subtitle inside that node: "D2 · Mermaid · PlantUML"
- "Decompiler :8090"

Data nodes, exact text:

- "PostgreSQL"
- "Neo4j"
- "Redis"
- "MinIO / S3"

Observability nodes, exact text:

- "Prometheus"
- "Grafana"

Verified access arrows:

- Browser → Caddy Edge :8000.
- Caddy Edge :8000 → Next.js :3000, label "Pages / BFF".
- Caddy Edge :8000 → Gin API :8080, label "REST / SSE".
- Caddy Edge :8000 → Yjs / Hocuspocus :1234, label "WebSocket /collab".
- Next.js :3000 → Gin API :8080, label "BFF / SSR".
- Yjs / Hocuspocus :1234 → Gin API :8080 with a dashed orange arrow labeled "internal snapshot".

Verified API arrows:

- Gin API :8080 ↔ PostgreSQL.
- Gin API :8080 ↔ Neo4j.
- Gin API :8080 ↔ Redis.
- Gin API :8080 ↔ MinIO / S3.
- Gin API :8080 → Renderers with a dashed orange arrow.
- Gin API :8080 → Decompiler :8090 with a dashed orange arrow.

Verified worker arrows:

- PostgreSQL ↔ Analysis Workers, label "claim jobs / status".
- MinIO / S3 ↔ Analysis Workers, label "source / artifacts".
- Analysis Workers → Neo4j, label "graph writes".
- PostgreSQL ↔ Generation Worker, label "claim runs / artifacts".
- Neo4j → Generation Worker, label "graph context".
- MinIO / S3 ↔ Generation Worker, label "evidence / artifacts".

Verified observability arrows:

- Gin API :8080 → Prometheus with a thin dotted teal arrow labeled "metrics".
- Analysis Workers → Prometheus with a thin dotted teal arrow labeled "metrics: Go / Java / Rust".
- Generation Worker → Prometheus with a thin dotted teal arrow labeled "metrics".
- Prometheus → Grafana.

Critical topology invariants:

- "Analysis Workers" is one visual cluster representing independent per-language worker containers. Do not add a separate Language Runtimes node.
- Analysis Workers and Generation Worker are siblings. Never connect them to each other.
- Never connect Generation Worker to Renderers or Decompiler.
- Neo4j points into Generation Worker for graph context; do not depict Generation Worker as the owner of analysis graph writes.
- Renderers and Decompiler are auxiliary tools called by Gin API only.
- Prometheus is an off-path scraper, not a business dependency.

Composition:

- Put Browser and Caddy Edge at the top.
- In ACCESS, place Next.js, Gin API and Hocuspocus as three siblings, with Gin API centered.
- In COMPUTE, place Analysis Workers and Generation Worker as two large sibling cards. Put Renderers and Decompiler in a smaller "auxiliary tools" area directly beneath Gin API.
- In DATA, align PostgreSQL, Neo4j, Redis and MinIO / S3 in one clean row.
- Put OBSERVABILITY on the far right.
- Use orthogonal connectors routed behind cards. Prefer clean shared connector buses to diagonal line clutter.

Visual encoding:

- blue solid: synchronous access and API data access;
- violet solid: worker claim/read/write paths;
- orange dashed: internal callback and auxiliary tool calls;
- teal dotted: metrics only.

Text constraints:

- Render supplied labels verbatim; no extra service names or claims.
- Exactly one instance of every node.
- Do not misspell Hocuspocus, PostgreSQL, Prometheus, Grafana, Neo4j, MinIO, Mermaid or PlantUML.
- No tiny footnotes, no fake numbers, no QPS, no HA labels.

Avoid: arrows through cards or labels, duplicate databases, floating connectors, central-worker-to-runtime topology, Kubernetes, Kafka, service mesh, cloud provider, autoscaling, replicas, microservice claims, brand logos, watermark, neon cyberpunk style, dark background.
