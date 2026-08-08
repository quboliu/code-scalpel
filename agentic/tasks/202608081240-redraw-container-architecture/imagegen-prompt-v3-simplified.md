# Image Gen Prompt V3｜准确性优先简化版

Use case: infographic-diagram

Asset type: one polished landscape architecture infographic for a Chinese backend interview study article

Primary request: Create a new Code Scalpel current-container architecture infographic from scratch. Accuracy is more important than showing every data-flow arrow. Use only the explicitly supplied source-verified facts. Never infer a connection.

Canvas and style: wide landscape, bright white background, refined enterprise technical-whitepaper aesthetic, crisp vector-like cards and typography, pale blue-gray panels, subtle shadows, restrained light-mode palette, excellent alignment and whitespace.

Title (verbatim): "CODE SCALPEL · 当前容器级架构"

Panels:

- "接入层 · ACCESS"
- "计算层 · COMPUTE"
- "数据层 · DATA"
- separate right-side panel "观测旁路 · OBSERVABILITY"

Access nodes:

- "Browser"
- "Caddy Edge :8000"
- "Next.js :3000"
- "Gin API :8080"
- "Yjs / Hocuspocus :1234"

Compute nodes:

- large card "Analysis Workers"
- first subtitle inside Analysis Workers: "Go · Java · Rust · C · C++ · Python · TypeScript · Polyglot"
- second subtitle inside Analysis Workers: "PG claim/status · MinIO source/artifacts · Neo4j graph writes"
- large sibling card "Generation Worker"
- subtitle inside Generation Worker: "PG runs/artifacts · Neo4j graph context (read) · MinIO evidence/artifacts"
- auxiliary card "Renderers"
- subtitle inside Renderers: "D2 · Mermaid · PlantUML"
- auxiliary card "Decompiler :8090"

Data nodes:

- "PostgreSQL"
- "Neo4j"
- "Redis"
- "MinIO / S3"

Observability nodes:

- "Prometheus"
- "Grafana"

Draw only these arrows:

Access:

- Browser → Caddy Edge :8000.
- Caddy Edge :8000 → Next.js :3000, label "Pages / BFF".
- Caddy Edge :8000 → Gin API :8080, label "REST / SSE".
- Caddy Edge :8000 → Yjs / Hocuspocus :1234, label "WebSocket /collab".
- Next.js :3000 → Gin API :8080, label "BFF / SSR".
- Yjs / Hocuspocus :1234 → Gin API :8080 with a dashed orange arrow labeled "internal snapshot".

API:

- Gin API :8080 → a single clean blue horizontal data-access bus above the DATA panel; branch that bus downward once to each of PostgreSQL, Neo4j, Redis and MinIO / S3. Do not add directional labels to these four branches.
- Gin API :8080 → Renderers with a dashed orange arrow.
- Gin API :8080 → Decompiler :8090 with a dashed orange arrow.

Observability:

- Gin API :8080 → Prometheus, teal dotted, label "metrics".
- Analysis Workers → Prometheus, teal dotted, label "metrics: Go / Java / Rust".
- Generation Worker → Prometheus, teal dotted, label "metrics".
- Prometheus → Grafana, teal dotted.

Critical no-arrow rule:

- Draw no violet or purple arrows anywhere.
- Draw no connector at all between Analysis Workers, Generation Worker and any individual data-store card.
- Draw no arrow between Analysis Workers and Generation Worker.
- The worker-to-data relationships are communicated only by the exact source-verified subtitles inside the two worker cards.
- Draw no arrow from Generation Worker to Renderers or Decompiler.
- Draw no metrics arrow from Renderers, Decompiler or a data store.

Composition:

- Browser and Caddy Edge centered at top.
- Next.js, Gin API and Hocuspocus as three siblings in ACCESS; Gin API centered.
- Analysis Workers and Generation Worker as two independent large sibling cards in COMPUTE.
- Renderers and Decompiler grouped as smaller orange-accent auxiliary tools directly beneath Gin API, visually separate from workers.
- Four data-store cards aligned in one row in DATA.
- OBSERVABILITY isolated at far right.
- All lines orthogonal and behind cards. No line through any text.

Visual encoding:

- blue solid = access and Gin API data access;
- orange dashed = internal callback and auxiliary tool calls;
- teal dotted = Prometheus metrics;
- include a compact three-item legend using exactly these meanings.

Text constraints:

- Render every supplied label verbatim.
- Exactly one instance of each node.
- Do not add any node, service, port, QPS, HA, autoscaling, microservice or Kubernetes claim.
- Do not misspell Hocuspocus, PostgreSQL, Prometheus, Grafana, Neo4j, MinIO, Mermaid or PlantUML.
- No extra footnotes or captions.

Avoid: unsupported worker-to-store arrows, duplicate databases, brand logos, cloud-provider icons, Kafka, service mesh, Kubernetes, dark background, neon, clutter, diagonal spaghetti lines, watermark.
