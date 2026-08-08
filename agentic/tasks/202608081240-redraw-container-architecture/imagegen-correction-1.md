# Image Gen 定向纠错 1

Use case: precise-object-edit

Edit target: the supplied Code Scalpel container architecture infographic.

Primary request: Change only the topology layout and arrow routing described below. Preserve the bright white enterprise-whitepaper visual style, title, four panels, typography, node names, palette, crisp vector-like finish, spacing quality and overall polish.

The current image has three serious topology errors:

1. It incorrectly draws "Analysis Worker → Generation Worker → Language Runtimes" as one horizontal chain.
2. It incorrectly routes metrics from Renderers/Decompiler instead of the three instrumented Go processes.
3. Its bottom data arrows cross excessively and obscure ownership.

Required corrected compute layout:

- Put "Analysis Worker" and "Generation Worker" as two independent sibling nodes. There must be no arrow between them.
- Put "Language Runtimes" directly below or to the right of "Analysis Worker"; draw exactly one purple arrow from Analysis Worker to Language Runtimes.
- Put "Renderers" and "Decompiler :8090" together in a separate auxiliary-tools group directly below or to the right of "Gin API :8080".
- Draw dashed orange arrows from Gin API :8080 to Renderers and to Decompiler :8090.
- Do not draw any arrow from Generation Worker to Renderers, Decompiler or Language Runtimes.

Required corrected queue/data layout:

- Draw one purple queue path from PostgreSQL to Analysis Worker labeled "SKIP LOCKED queue".
- Draw a separate purple queue path from PostgreSQL to Generation Worker labeled "SKIP LOCKED queue".
- Draw Analysis Worker outputs only to Neo4j and MinIO / S3.
- Draw Generation Worker outputs to PostgreSQL, Neo4j and MinIO / S3.
- Keep Gin API data access to PostgreSQL, Neo4j, Redis and MinIO / S3.
- Route arrows in clean orthogonal lanes behind nodes. Use a shared horizontal data-access bus if needed. No arrow may cross through a label.

Required corrected observability:

- Draw exactly three thin dotted teal metric paths into Prometheus: one from Gin API :8080, one from Analysis Worker, and one from Generation Worker.
- Draw no metric path from Renderers, Decompiler, Language Runtimes or data stores.
- Keep Prometheus → Grafana.

Preserve these already-correct relationships:

- Browser → Caddy Edge :8000.
- Caddy Edge → Next.js :3000, Gin API :8080 and Yjs / Hocuspocus :1234.
- Next.js :3000 → Gin API :8080.
- Yjs / Hocuspocus :1234 → Gin API :8080 with dashed orange "internal snapshot".

Text invariants:

- Keep every existing node label exactly once and spell it exactly.
- Keep the subtitle "Java · Rust · TypeScript · C · C++ · Python".
- Keep the subtitle "D2 · Mermaid · PlantUML".
- Do not add nodes, ports, technologies, legends, footnotes or claims.

Avoid: duplicate nodes, unconnected nodes, free-floating arrows, diagonal line clutter, arrows through text, dark background, Kubernetes/cloud icons, watermark.
