# Image Gen Prompt：进程与子进程图中文版

Use case: text-localization
Asset type: localized technical infographic for a Chinese backend interview study guide
Input image: Image 1 is the edit target and the immutable visual/source-of-truth reference.

Primary request: Create a Simplified Chinese localized version of this exact infographic. Change explanatory text only. Preserve every box, icon, divider, arrow, line style, position, size, color, hierarchy, process relationship, and number exactly. Do not add or remove any node or connector.

Use the same typography style and fit the Chinese text cleanly inside the existing areas. Keep every professional term, product name, executable, command, filename, language name, and runtime label not explicitly replaced below verbatim in English.

Replace only these strings, verbatim:

- `CODE SCALPEL · PROCESS & SUBPROCESS MAP` → `CODE SCALPEL · 进程与子进程结构图`
- `ENTRY PROCESSES` → `入口进程`
- `GO BACKEND PROCESSES` → `Go 后端进程`
- `TRANSIENT SUBPROCESSES` → `瞬态子进程`
- `8 Analysis Worker containers` → `8 个 Analysis Worker 容器`
- every `Go process` → `Go 进程`
- every `transient per job` → `每个 Job 瞬态创建`
- `Go analyzer · in runner` → `Go analyzer · 在 runner 内`
- `optional post-success · parent = worker` → `成功后可选 · 父进程 = worker`
- `Data Stores` → `数据存储`
- `Other Service Processes` → `其他服务进程`
- `Observability` → `可观测性`
- `one labeled service item = one OS process` → `每个带标签的 service 项 = 一个 OS process`
- `nested card = child process` → `嵌套卡片 = child process（子进程）`
- `transient = exists only while work runs` → `transient = 仅在任务执行期间存在`
- `peer cards = separate address spaces` → `同级卡片 = 独立 address space`

Critical invariants: Keep these and all other unlisted text exactly: `Caddy`, `caddy run`, `Next.js`, `node server.js`, `Gin API`, `/app/server`, `Hocuspocus`, `npm start`, `node index.js`, `Analysis Worker`, `Generation Worker`, `worker`, `mode=generation`, `analyze-runner`, `Go analyzer`, `runner`, `Java`, `SootUp JVM`, `Rust`, `C`, `C++`, `Python`, `Joern`, `TypeScript`, `Node analyzer`, `layout-forcemap`, `Node`, `D2 renderer`, `d2 CLI`, `Mermaid renderer`, `mmdc`, `Chromium`, `Decompiler`, `CFR JVM`, `PostgreSQL`, `Neo4j`, `Redis`, `MinIO`, `PlantUML server`, `JVM`, `Draw.io`, `Java web app`, `Prometheus`, `Grafana`, `OS process`, `child process`, `transient`, `address space`.

Avoid: English paraphrasing, extra captions, mistranslated technical terms, spelling changes, topology changes, arrow changes, cropped text, watermarks.
