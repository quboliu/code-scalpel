# Image Gen 最终基础 Prompt

Use case: infographic-diagram

Asset type: landscape architecture infographic for a Chinese backend engineering interview study article

Primary request: Create one polished, presentation-grade system architecture infographic for Code Scalpel. It must communicate the verified current multi-container deployment topology, not a hypothetical microservice or Kubernetes architecture.

Canvas: wide 16:9 landscape, high resolution, bright white background, generous margins, crisp readable typography.

Style/medium: precise vector-like enterprise architecture infographic, refined technical whitepaper aesthetic, clean thin-line infrastructure icons, subtle shadows, restrained depth, excellent alignment and spacing. Light mode only. Use pale blue-gray layer panels rather than a dark background.

Title (verbatim): "CODE SCALPEL · 当前容器级架构"

Layout:

1. At the top, one external node labeled "Browser".
2. Below it, a rounded panel labeled "接入层 · ACCESS".
3. Below that, a larger rounded panel labeled "计算层 · COMPUTE".
4. At the bottom, a rounded panel labeled "数据层 · DATA".
5. On the right, a separate narrow vertical panel labeled "观测旁路 · OBSERVABILITY".

Access nodes, exact text:

- "Caddy Edge :8000"
- "Next.js :3000"
- "Gin API :8080"
- "Yjs / Hocuspocus :1234"

Compute nodes, exact text:

- "Analysis Worker"
- "Generation Worker"
- "Language Runtimes"
- smaller subtitle inside Language Runtimes: "Java · Rust · TypeScript · C · C++ · Python"
- "Renderers"
- smaller subtitle inside Renderers: "D2 · Mermaid · PlantUML"
- "Decompiler :8090"

Data nodes, exact text:

- "PostgreSQL"
- "Neo4j"
- "Redis"
- "MinIO / S3"

Observability nodes, exact text:

- "Prometheus"
- "Grafana"

Required connections:

- Browser to Caddy Edge :8000.
- Caddy Edge to Next.js :3000, label the arrow "Pages / BFF".
- Caddy Edge to Gin API :8080, label the arrow "REST / SSE".
- Caddy Edge to Yjs / Hocuspocus :1234, label the arrow "WebSocket /collab".
- Next.js :3000 to Gin API :8080, label the arrow "BFF / SSR".
- Yjs / Hocuspocus :1234 back to Gin API :8080 with a dashed orange arrow labeled "internal snapshot".
- Gin API :8080 to PostgreSQL, Neo4j, Redis and MinIO / S3.
- Gin API :8080 to Renderers with a dashed orange support arrow.
- Gin API :8080 to Decompiler :8090 with a dashed orange support arrow.
- PostgreSQL to Analysis Worker and Generation Worker with purple queue arrows labeled "SKIP LOCKED queue".
- Analysis Worker to Language Runtimes.
- Analysis Worker to Neo4j and MinIO / S3.
- Generation Worker to PostgreSQL, Neo4j and MinIO / S3.
- Gin API :8080, Analysis Worker and Generation Worker to Prometheus using thin dotted teal arrows labeled "metrics".
- Prometheus to Grafana.

Visual encoding:

- Blue solid arrows: browser and synchronous request paths.
- Purple solid arrows: asynchronous analysis and generation paths.
- Orange dashed arrows: internal callback and auxiliary tool calls.
- Teal dotted arrows: metrics only.
- Make the central main path visually dominant: Browser → Caddy Edge → Gin API → PostgreSQL queue → Analysis Worker → Language Runtimes → Neo4j / MinIO.
- Keep observability clearly off to the side; it must not look like part of the business request path.
- Use recognisable but generic icons: browser window, reverse proxy gateway, web app, API hexagon, workers/gears, runtime brackets, database cylinders, object storage cube, metrics chart.

Text constraints:

- Render every supplied label verbatim.
- Do not add any service names, technologies, ports, legends, metrics, QPS numbers or captions beyond the supplied text.
- Do not misspell Hocuspocus, PostgreSQL, Prometheus, Grafana, Neo4j, MinIO, Mermaid or PlantUML.
- No tiny footnotes.

Accuracy constraints:

- Exactly one instance of every named node.
- No duplicate PostgreSQL, Redis, Neo4j or MinIO.
- Do not connect Browser directly to data stores or workers.
- Do not connect Grafana into the business path.
- Do not portray Kubernetes, service mesh, cloud provider, message broker, Kafka or load-balancer replicas.
- Do not claim HA, autoscaling or microservices.
- Keep arrows behind nodes, never through labels.

Color palette: white, slate gray, pale blue, cobalt blue, restrained violet, soft orange and teal. Strong contrast for text, accessible light-mode palette.

Avoid: dark background, neon cyberpunk style, isometric cityscape, decorative code, logos, trademarks, cloud-provider icons, 3D chrome, clutter, excessive gradients, watermark.
