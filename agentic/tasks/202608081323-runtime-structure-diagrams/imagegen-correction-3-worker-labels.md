# Correction 3：Worker pool 注记

```text
Use case: precise-object-edit
Input images: Image 1 is the edit target, the Analysis Worker concurrency and job execution diagram.
Primary request: change only the autoscale card and workerLoop pool annotations.
Required edit:
- In the autoscale card keep "autoscale loop", "current Compose: Go / TypeScript 1..2; others 1", and "target = clamp(pending + busy, min, max)". Remove "wait: NOTIFY or 30s fallback" from this card.
- In the small dashed note beside the workerLoop cards, replace "N = 0..N (dynamic)" with "N = min..max (configured)".
- Add "idle wait: NOTIFY or 30s fallback" inside that same dashed workerLoop note.
- Keep "each claims at most one job at a time".
Constraints: change only these annotation texts and their local spacing; preserve all process, goroutine, PostgreSQL, heartbeat, subprocess, IR, Neo4j, success/retry flows and legend exactly; no watermark.
```
