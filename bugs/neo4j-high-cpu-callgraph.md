# Neo4j high CPU during Go SSA CALLS write

## Summary
Neo4j (Java process) uses high CPU because a long-running transaction is creating大量 CALLS 关系。The heavy write is triggered by the Go SSA/callgraph analyzer producing many CALLS edges, and the writer uses per-edge MATCH + CREATE, which is slow at scale.

## Evidence
- Host `top` showed a Java process at ~127% CPU.
- Process is Neo4j:
  - `/opt/java/openjdk/bin/java ... org.neo4j.server.CommunityEntryPoint`
- Neo4j `SHOW TRANSACTIONS` revealed a multi-hour running transaction from the worker container:
  - Query: `MATCH (source {id: $sourceId, project_id: $projectId}) MATCH (target {id: $targetId, project_id: $projectId}) CREATE (source)-[r:CALLS $props]->(target)`
  - Running > 2 hours.

## Impact
- High CPU usage on host.
- Analysis job stalls at ~70% while Neo4j writes edges.

## Suspected Cause
Per-edge MATCH + CREATE (no batching) for a large callgraph leads to heavy CPU and long transactions. With SSA/callgraph enabled, CALLS edges can explode (especially across packages). The writer issues one Cypher query per edge:
```
MATCH (source {id: $sourceId, project_id: $projectId})
MATCH (target {id: $targetId, project_id: $projectId})
CREATE (source)-[r:CALLS $props]->(target)
```
This results in:
- Very high query count (one per edge).
- High CPU in Neo4j (matching nodes repeatedly).
- Long-running transaction in the Neo4j transaction list.

## Deeper Analysis Notes
- The long transaction observed was created by the worker while writing CALLS edges (not by Java worker logic).
- The CALLS write step happens after analysis progress reaches ~70% (per worker progress updates), matching the observed stall.
- There is no batching or UNWIND usage in `pkg/graph/neo4j/writer.go`, so the transaction remains open for a long time.
- A large callgraph (SSA) is expected to generate many edges, so the current write strategy scales poorly.

## Follow-up (tuning ideas)
- Batch writes (UNWIND + CREATE) for CALLS edges.
- Add composite index or constraint on `(project_id, id)` to speed MATCH.
- Consider relationship deduping or limiting callgraph scope (algorithm, depth, or package filters).
