# Space load tests

task 202605240923-space-storage-m1-foundations (T12).

## Goal

Verify the M1 storage stack hits its acceptance bands:

| Goal | Metric | Target |
|---|---|---|
| G2 | GET /space/tree + /space/content | ≥ 5 000 QPS, p99 < 50 ms |
| G3 | PUT /space/content | ≥ 500 QPS, p99 < 200 ms |
| G5 | rename on 1M items | p99 < 100 ms (separate fixture, TBD) |

## Run

```bash
# Pre-req: install k6 (https://k6.io/docs/getting-started/installation/).
export BASE_URL=http://192.168.67.3:8080
export TOKEN=$(cat ~/.code-scalpel-token)
export PROJECT_ID=d90cc154-53cc-4693-809b-94d201f26af0   # demo codeset

k6 run benchmarks/space/k6_tree_and_content.js
```

## Fixture seed (TBD)

The script assumes the project already has ≥ 100 items so the tree
query realistically pays for ltree GIST cost. A seeder
(`benchmarks/space/seed.go`) is queued for follow-up — for now, run
against an existing codeset with non-trivial space content.

## Output

k6 emits per-scenario summary. The `thresholds` block in the script
fails the run if either:

- `http_req_duration{scenario:reads} p(99) ≥ 50ms` (G2 violation)
- `http_req_duration{scenario:writes} p(99) ≥ 200ms` (G3 violation)
- `http_req_failed rate ≥ 1%`

## What's not covered yet

- G1 (large file upload): covered by manual smoke (upload 50 MB via
  /space/upload, expect 200; upload 600 MB via /space/upload/init →
  presigned PUT → /complete, expect 200).
- G4 (HA degradation): manual chaos — `docker compose stop redis`
  while load is running; expect graceful degradation to direct DB
  with rate-limited 429s, not 500.
- G5 (1M items rename): needs a 1M-row seeder; queued for follow-up.
- G6 (multi-tab same file): manual — open two tabs, edit at the same
  time, expect last-write-wins + 409 on the loser.
- G7 (Yjs collab): M2 only.
