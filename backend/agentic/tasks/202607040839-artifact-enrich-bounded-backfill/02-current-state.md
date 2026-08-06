# Current State

## Evidence

Postgres failure snapshot:

- `artifact.enrich`: failed, attempts=3, timeout after 5m.
- `artifact.profile`: failed, attempts=0, dependency failure from enrich.
- `artifact.lexicon`: succeeded.
- `artifact.diagram`: succeeded.

Neo4j counts for oceanbase:

- total `Entity`: 174182
- missing embedding: 125582
- embedded: 48600
- missing enrichment candidates by kind:
  - `Function`: 105260
  - `Package`: 13666
  - `Method`: 5915
  - `Struct`: 741

Runtime snapshot at failure:

- generation-worker CPU was low.
- Neo4j CPU was moderate.
- The failure was a bounded handler deadline, not a machine-wide CPU stall.

## Root Cause

`artifact.enrich` tries to synchronously embed every Neo4j candidate under a 5 minute track timeout. Large projects can exceed that bound by two orders of magnitude.

The processor also treats `enrich` as a hard prerequisite of `profile`, so optional vector enrichment failure makes project profile generation fail even when deterministic analysis and lexicon evidence are already available.

