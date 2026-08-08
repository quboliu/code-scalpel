# Image Gen 定向纠错 5｜基于正确观测版删除紫线

Use case: precise-object-edit

Edit target: the supplied Code Scalpel infographic that already has the correct three Prometheus inputs: Gin API, Analysis Workers, and Generation Worker.

Primary request: Remove only the unreliable violet worker-to-data arrows and move their source-verified meanings into the two worker cards. Preserve all already-correct architecture connections.

Preserve exactly, without moving or rerouting:

- Browser → Caddy Edge.
- Caddy Edge → Next.js, Gin API, Hocuspocus.
- Next.js → Gin API.
- Hocuspocus → Gin API "internal snapshot".
- Gin API → Renderers and Decompiler.
- Gin API blue data-access bus → PostgreSQL, Neo4j, Redis, MinIO / S3.
- Gin API → Prometheus "metrics".
- Analysis Workers → Prometheus "metrics: Go / Java / Rust".
- Generation Worker → Prometheus "metrics".
- Prometheus → Grafana.
- all nodes, panels, positions, colors, icons, title and non-violet text.

Make only these changes:

1. Delete every violet/purple arrow and every violet/purple line label between workers and data stores. There must be no violet line anywhere.
2. In the "Analysis Workers" card, preserve the existing language subtitle and add one readable second subtitle exactly:
   "PG claim/status · MinIO source/artifacts · Neo4j graph writes"
3. In the "Generation Worker" card, add one readable subtitle exactly:
   "PG runs/artifacts · Neo4j graph context (read) · MinIO evidence/artifacts"
4. Remove only the violet legend entry. Keep the blue, orange and teal legend entries.

Hard invariants:

- Do not create any new arrow or connector.
- Do not move any blue, orange or teal path.
- Do not connect workers to each other.
- Do not connect Hocuspocus, Renderers, Decompiler or data stores to Prometheus.
- Do not remove or alter the existing Gin API blue data-access bus and its four store branches.
- Do not add, delete, duplicate or rename nodes.
- No extra words, ports, technologies, footnotes or claims.
- Keep the overall bright enterprise-whitepaper style.
