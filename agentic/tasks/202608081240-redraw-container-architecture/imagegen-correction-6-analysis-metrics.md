# Image Gen 定向纠错 6｜消除 Analysis metrics 歧义

Use case: precise-object-edit

Edit target: the supplied Code Scalpel infographic with no violet worker-data arrows.

Change only the ambiguous Analysis Workers metrics representation. Preserve every other pixel-level architectural relationship, node, panel, title, card position, text, icon, blue line, orange line, teal line, data bus and legend.

Make exactly these changes:

1. Delete the teal dotted path and label "metrics: Go / Java / Rust" that is visually hidden behind or emerges from the Generation Worker card.
2. Add one readable final subtitle inside the "Analysis Workers" card:
   "Prometheus scrape: Go / Java / Rust"

Preserve these teal paths without any change:

- Gin API :8080 → Prometheus, label "metrics".
- Generation Worker → Prometheus, label "metrics".
- Prometheus → Grafana.

Hard invariants:

- Do not create a new teal path from Analysis Workers.
- Do not move or reroute the Gin API or Generation Worker metrics paths.
- Do not connect Hocuspocus, Renderers, Decompiler or a data store to Prometheus.
- Do not alter worker data subtitles.
- Do not create any violet line.
- Do not add any other text, node, port, legend or claim.
