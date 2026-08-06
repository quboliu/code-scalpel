# Commands

```bash
# Unit tests
go test ./pkg/artifact ./pkg/graph/neo4j ./internal/config

# Full test suite
go test ./...

# Build and deploy backend workers
docker compose -f deployments/docker-compose.yml build server worker generation-worker worker-polyglot-runtime worker-c-runtime worker-cpp-runtime worker-java-runtime worker-python-runtime worker-rust-runtime worker-ts-runtime
docker compose -f deployments/docker-compose.yml up -d server worker generation-worker worker-polyglot-runtime worker-c-runtime worker-cpp-runtime worker-java-runtime worker-python-runtime worker-rust-runtime worker-ts-runtime

# Single seed validation round
TARGET_STREAK=1 POLL_SECONDS=30 STALL_SECONDS=900 .codex-scratch/run-146-five-clean.sh
```

