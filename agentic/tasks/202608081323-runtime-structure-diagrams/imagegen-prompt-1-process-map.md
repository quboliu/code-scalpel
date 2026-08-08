# Image Gen Prompt 1：进程树

```text
Use case: infographic-diagram
Asset type: technical interview architecture infographic embedded in a Markdown article
Primary request: create a precise runtime process and subprocess map for Code Scalpel. This is a new independent diagram, not an edit.
Scene/backdrop: clean white to very light blue background, subtle blue section outlines, generous whitespace
Style/medium: polished vector-like engineering infographic, crisp sans-serif typography, restrained blue/teal/orange accents, same visual family as a premium cloud architecture slide
Composition/framing: 3:2 landscape. Four horizontal bands: ENTRY PROCESSES, GO BACKEND PROCESSES, TRANSIENT SUBPROCESSES, DATA / TOOLS. Use nesting to show parent-child process relationships. Use arrows only for parent starts child; use thin neutral connectors for inter-process HTTP/WS.
Title (verbatim): "CODE SCALPEL · PROCESS & SUBPROCESS MAP"
Required text (verbatim):
"Caddy · caddy run"
"Next.js · node server.js"
"Hocuspocus · npm start"
"node index.js"
"Gin API · /app/server"
"8 Analysis Worker containers"
"worker · Go process"
"Generation Worker"
"worker · mode=generation"
"analyze-runner · transient per job"
"Go analyzer · in runner"
"Java · SootUp JVM"
"Rust / C / C++ / Python · Joern"
"TypeScript · Node analyzer"
"layout-forcemap · Node"
"D2 renderer → d2 CLI"
"Mermaid renderer → mmdc / Chromium"
"Decompiler → CFR JVM"
"PostgreSQL · Neo4j · Redis · MinIO"
"Prometheus · Grafana"
"one card = one OS process"
"nested card = child process"
"transient = exists only while work runs"
Required topology:
- Caddy, Next.js, Gin API and Hocuspocus are separate peer processes.
- Put node index.js inside Hocuspocus npm start as its child.
- Put 8 Analysis Worker containers as a family of independent worker Go processes.
- Each worker may start analyze-runner as a transient child per claimed job.
- Under analyze-runner, show four alternatives: Go analyzer in the runner; Java SootUp JVM; Joern for Rust/C/C++/Python; TypeScript Node analyzer.
- Show layout-forcemap Node as a separate optional transient child started after analysis, not as a child of the language engine.
- Show Generation Worker as a sibling process family. It must have no analyze-runner child.
- Show auxiliary renderers as independent services with their own transient CLI/JVM children.
- Group data stores and observability as independent service processes, not children of Gin.
Constraints: exact labels only; every process label appears once; all arrows have visible endpoints; nested boxes must make parent-child direction unambiguous; no tiny footnotes; no logos; no watermark
Avoid: container data-flow diagram; worker-to-database arrows; Generation Worker to analyze-runner; central worker controlling remote language containers; Node.js equals one thread; Kubernetes; message broker; invented services; duplicate labels; decorative 3D art
```
