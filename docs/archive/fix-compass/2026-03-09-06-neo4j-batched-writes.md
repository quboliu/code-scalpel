# Fix Compass 06

## Identity

- Date: 2026-03-09
- Scope: Neo4j graph write stage
- Symptom: analysis jobs stalled indefinitely at 70%
- Severity: Critical
- Status: Fixed

## Field Signal

- Worker jobs advanced to 70% and then stayed in `processing` for tens of minutes.
- `SHOW TRANSACTIONS` in Neo4j showed a long-running query:
  - `MATCH (source {id: $sourceId, project_id: $projectId})`
  - `MATCH (target {id: $targetId, project_id: $projectId})`
  - `CREATE (source)-[r:CALLS $props]->(target)`
- The transaction stayed open while worker heartbeat updates kept succeeding.

## Root Cause

- Graph writing used one huge transaction plus one Cypher query per node or edge.
- Edge creation repeated two full node matches for every single relationship.
- There was no shared `Entity` label or `(project_id, id)` composite index for the relationship match path.

## Repair

- Added a shared `Entity` label to all written graph nodes.
- Added a composite Neo4j index on `(project_id, id)` for `:Entity`.
- Replaced per-node and per-edge writes with `UNWIND` batch writes.
- Split node and edge persistence into bounded batches instead of one monolithic transaction.
- Ensured worker startup also provisions the required indexes.

## Verification

- The problematic per-edge query is no longer the write path.
- The graph model now supports indexed source/target lookup during batched relationship creation.
- The system architecture now matches the previously observed production bottleneck pattern in `bugs/neo4j-high-cpu-callgraph.md`.

## Prevention

- Treat graph persistence as a bulk ingestion problem, not an ORM-style row-at-a-time workload.
- Add progress metrics and timing around each write batch so 70% stage latency is visible before it becomes a stall.
