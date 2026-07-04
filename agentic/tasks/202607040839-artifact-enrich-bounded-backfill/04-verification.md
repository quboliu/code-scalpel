# Verification

## Unit and Package Tests

```bash
go test ./pkg/artifact ./pkg/graph/neo4j ./internal/config
```

Result: passed.

```bash
go test ./...
```

Result: passed.

## Runtime Validation

```bash
docker compose -f deployments/docker-compose.yml build server worker generation-worker worker-polyglot-runtime worker-c-runtime worker-cpp-runtime worker-java-runtime worker-python-runtime worker-rust-runtime worker-ts-runtime
docker compose -f deployments/docker-compose.yml up -d server worker generation-worker worker-polyglot-runtime worker-c-runtime worker-cpp-runtime worker-java-runtime worker-python-runtime worker-rust-runtime worker-ts-runtime
TARGET_STREAK=1 POLL_SECONDS=30 STALL_SECONDS=900 .codex-scratch/run-146-five-clean.sh
```

Result: passed.

- `code_analysis`: 146/146 success, 0 failed.
- `artifact.enrich`: 146/146 success, 0 failed.
- `artifact.lexicon`: 146/146 success, 0 failed.
- `artifact.profile`: 146/146 success, 0 failed.
- `artifact.diagram`: 146/146 success, 0 failed.

The original failure project `seed-batch-20260703T062116Z-oceanbase` passed all four tracks:

- `enrich`: succeeded attempt 1, `fidelity=deep_partial`, `reason=candidate_budget_exhausted`, `embedded_count=5000`.
- `lexicon`: succeeded attempt 1.
- `profile`: succeeded attempt 1.
- `diagram`: succeeded attempt 1.

## Observation Outside This Gate

`code_analysis.deep_enrich` still has pending retries for 16 large C/C++/Python repositories after Joern frontend processes were killed. This is the optional deep layer, not the base `code_analysis` or artifact gate validated above. It should be handled as a separate Joern resource/deep-fidelity task.
