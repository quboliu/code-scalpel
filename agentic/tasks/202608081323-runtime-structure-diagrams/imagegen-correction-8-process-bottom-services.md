# Correction 8：进程图补齐 PlantUML 与 Draw.io

```text
Use case: precise-object-edit
Input images: Image 1 is the edit target, the latest Code Scalpel process and subprocess map.
Primary request: change only the bottom "DATA / TOOLS" band and the first legend item.
Required edit:
- Reflow the bottom band into three peer group boxes with no arrows.
- Left group title "Data Stores" containing exactly "PostgreSQL", "Neo4j", "Redis", "MinIO" as four separate labeled service items.
- Middle group title "Other Service Processes" containing exactly two separate labeled service items: "PlantUML server · JVM" and "Draw.io · Java web app".
- Right group title "Observability" containing exactly "Prometheus" and "Grafana" as two separate labeled service items.
- Replace the first legend text "one card = one OS process" with "one labeled service item = one OS process".
Constraints: change only the bottom band and first legend item; preserve Entry, Go Backend, transient subprocess, renderer topology, Generation Worker, other legend items, title, colors and canvas exactly; no network arrows; no watermark.
```
