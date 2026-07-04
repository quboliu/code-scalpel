# Design

## Chosen Fix

1. Bound `artifact.enrich` by candidate budget and deadline headroom.
2. Return `succeeded` with explicit `partial/degraded/fidelity` metadata when the enrichment budget is exhausted.
3. Treat missing embedding provider as a degraded enrichment result instead of failing the artifact pipeline.
4. Make `artifact.profile` depend on `lexicon` only. Enrichment is a deep retrieval enhancement, not a profile correctness prerequisite.
5. Keep `lexicon` as the hard profile dependency because profile generation needs the canonical project vocabulary and exported artifact.
6. Treat Neo4j `EquivalentSchemaRuleAlreadyExists` during vector index creation as idempotent success.

## Rejected Fix

Only increasing `ARTIFACT_ENRICH_TIMEOUT` is rejected. It would make this seed run slower and still fail for larger repositories or slower embedding providers.

## Operational Contract

`artifact.enrich` is a best-effort deep-fidelity backfill:

- `fidelity=deep` when all candidates are processed.
- `fidelity=deep_partial` when a bounded batch is processed and more candidates likely remain.
- `fidelity=deep_unavailable` when no embedding provider is configured.

Profile and lexicon success remain the key signals for project-readable artifact completion.

