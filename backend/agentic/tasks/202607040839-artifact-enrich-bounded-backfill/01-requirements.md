# Requirements

## Trigger

The single 146-repository seed run failed in artifact generation:

- `seed-batch-20260703T062116Z-oceanbase`
- `artifact.enrich` failed after 3 attempts with `artifact enrich timed out after 5m0s: context deadline exceeded`
- `artifact.profile` failed without running because `enrich` was treated as a required dependency.

## Required outcome

- Run one full 146-repository validation round, not five consecutive rounds.
- Fix the root cause rather than increasing timeout blindly.
- Preserve the ADR 0020 contract: one artifact track must not take down unrelated tracks.
- Make large-repository enrichment bounded, observable, and safe to degrade.

