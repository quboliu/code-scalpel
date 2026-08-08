# Image Gen Prompt 4：Go GMP

```text
Use case: scientific-educational
Asset type: interview study infographic for Go runtime scheduling
Primary request: create a technically precise Go GMP scheduling diagram, grounded with Code Scalpel API and Worker goroutine examples.
Scene/backdrop: clean white classroom-slide background with subtle blue grid and generous whitespace
Style/medium: polished flat systems diagram, crisp sans-serif, blue G cards, violet P cards, dark M thread cards, teal netpoll, orange blocking syscall, restrained GC note
Composition/framing: 3:2 landscape. Runnable goroutines at top, scheduler queues and P in middle, M and CPU execution at bottom, netpoll and blocking syscall side lanes.
Title (verbatim): "GO RUNTIME · G–P–M SCHEDULING"
Required text (verbatim):
"G · goroutine"
"API request"
"SSE stream"
"background loop"
"workerLoop"
"job heartbeat"
"local run queue"
"global run queue"
"work stealing"
"P · execution context"
"count = GOMAXPROCS"
"M · OS thread"
"runs Go code only with a P"
"CPU"
"netpoll"
"network wait parks G"
"ready → runnable"
"blocking syscall"
"P can move to another M"
"GC · concurrent work + brief stop phases"
"many G → fewer P → runtime-managed M"
"project examples, not fixed counts"
Required topology:
- Many G cards feed local run queues; include a global run queue and a visible work-stealing arrow between P lanes.
- Each P is attached to an M while executing Go code; several G take turns on each P. Do not draw permanent one-to-one identity between G and M.
- netpoll receives a network-waiting G and later returns it to runnable queues.
- blocking syscall shows an M blocked while its P may move to another M.
- CPU execution is below M.
- Put Code Scalpel examples only inside G cards; do not imply the project implements its own scheduler.
Constraints: exact labels; scientifically accurate; clear arrow directions; readable at article width; no numeric snapshot counts; no logos; no watermark
Avoid: G=P=M; one goroutine per thread; P equals physical CPU core; netpoll as a user-space project service; GC stops everything for its entire duration; Kubernetes; containers; decorative mascots
```
