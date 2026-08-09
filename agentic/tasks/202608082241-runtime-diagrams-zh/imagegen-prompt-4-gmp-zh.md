# Image Gen Prompt：Go GMP 图中文版

Use case: text-localization
Asset type: localized technical infographic for a Chinese backend interview study guide
Input image: Image 1 is the edit target and immutable visual/source-of-truth reference.

Primary request: Create a Simplified Chinese explanatory-text version of this exact Go runtime infographic. Preserve every G/P/M card, run queue, arrow, dashed path, bracket, icon, position, number, ellipsis, color, and scheduling relationship. Translate only approved explanatory text. Professional terms and runtime state names must remain in English.

Replace only these strings, verbatim:

- `GO RUNTIME · G-P-M SCHEDULING` → `GO RUNTIME · G-P-M 调度模型`
- every `API request` → `API 请求`
- every `background loop` → `后台 loop`
- `job heartbeat` → `Job heartbeat`
- `number of P = GOMAXPROCS` → `P 的数量 = GOMAXPROCS`
- every `P · execution context` → `P · execution context（执行上下文）`
- every `M · OS thread` → `M · OS thread（操作系统线程）`
- every `runs Go code only with a P` → `只有持有 P 时才能执行 Go code`
- `network wait parks G` → `network wait 时挂起 G`
- `P can move to another M` → `P 可转移到另一个 M`
- `M blocked in syscall (no Go code)` → `M 阻塞在 syscall（不执行 Go code）`
- `GC · concurrent work + brief stop phases` → `GC · 并发工作 + 短暂停顿阶段`
- `many G → fewer P → runtime-managed M` → `大量 G → 较少 P → runtime 管理 M`
- `project examples, not fixed counts` → `项目示例，并非固定数量`

Critical invariants: Keep all unlisted text verbatim, especially `GO RUNTIME`, `G-P-M`, `G`, `goroutine`, `API`, `SSE stream`, `loop`, `workerLoop`, `Job heartbeat`, `local run queue`, `global run queue`, `GOMAXPROCS`, `work stealing`, `P`, `execution context`, `M`, `OS thread`, `Go code`, `CPU`, `netpoll`, `network wait`, `ready → runnable`, `blocking syscall`, `syscall`, `GC`, `runtime`.

Avoid: translating professional terms, changing scheduler semantics, adding or deleting G/P/M cards, changing arrow destinations, changing colors or layout, extra captions, watermark.
