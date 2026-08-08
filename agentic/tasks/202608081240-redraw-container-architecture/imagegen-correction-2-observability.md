# Image Gen 定向纠错 2｜只修观测旁路

Use case: precise-object-edit

Edit target: the supplied second Code Scalpel architecture infographic.

Change only the teal dotted observability connections and their labels. Preserve every panel, card, title, non-teal arrow, node position, typography, icon, color, legend and all other visual details exactly.

Delete every existing teal dotted path into Prometheus.

Create exactly these three teal dotted paths into Prometheus:

1. From "Gin API :8080" to "Prometheus", label "metrics".
2. From "Analysis Workers" to "Prometheus", label "metrics: Go / Java / Rust".
3. From "Generation Worker" to "Prometheus", label "metrics".

Keep exactly one teal dotted arrow from "Prometheus" to "Grafana".

Hard invariants:

- No teal dotted path may start from Renderers, Decompiler :8090, PostgreSQL, Neo4j, Redis or MinIO / S3.
- The label "metrics: Go / Java / Rust" must belong only to the path from Analysis Workers.
- Do not move or redraw any blue, violet or orange connection.
- Do not add text, nodes, ports, legends or claims.
- Do not change the overall composition or style.
