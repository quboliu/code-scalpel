# Code Scalpel Makefile
# Build and development tasks for the static analysis platform

.PHONY: all build build-cli build-server build-worker build-runner test lint gate hooks clean help sync-go-version
.PHONY: run-server docker-up docker-down docker-logs migrate
.PHONY: test-unit test-integration test-e2e test-all test-coverage test-frontend
.PHONY: bench bench-pkg bench-baseline bench-compare bench-report
.PHONY: bench-analyzer-profile bench-integration bench-load bench-profile bench-regression

# Variables
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo "dev")
GIT_COMMIT ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo "unknown")
BUILD_DATE ?= $(shell date -u +"%Y-%m-%dT%H:%M:%SZ")
LDFLAGS = -ldflags "-X main.version=$(VERSION) -X main.gitCommit=$(GIT_COMMIT) -X main.buildDate=$(BUILD_DATE)"

# Output directory
BIN_DIR ?= $(shell bash -c 'source "$(MONOREPO_ROOT)/scripts/deployment-paths.sh" && printf "%s/bin" "$$CS_PROJECT_BUILD_ROOT"')
BACKEND_DIR := $(patsubst %/,%,$(dir $(abspath $(lastword $(MAKEFILE_LIST)))))
MONOREPO_ROOT := $(abspath $(BACKEND_DIR)/..)
COMPOSE_WRAPPER := $(MONOREPO_ROOT)/scripts/compose.sh
COMPOSE_FILE := $(BACKEND_DIR)/deployments/docker-compose.yml

# Default target
all: build

# Build all binaries
build: build-cli build-server build-worker build-runner
	@echo "All binaries built successfully"

# Go 版本单一来源：从 go.mod 同步到所有 Dockerfile 的 golang base 镜像。
# 升级 go.mod 的 go 指令后跑此命令；CI 有 --check 漂移门禁防忘记。
sync-go-version:
	@bash scripts/sync-go-version.sh

# Local quality gate: mirrors CI checks that do not require external services.
gate:
	@bash scripts/gate.sh

# Install versioned Git hooks for this clone.
hooks:
	@$(MAKE) -C .. hooks

# Build CLI tool
build-cli:
	@echo "Building CLI..."
	@test -n "$(BIN_DIR)" && mkdir -p "$(BIN_DIR)"
	go build $(LDFLAGS) -o "$(BIN_DIR)/code-scalpel" ./cmd/cli

# Build API server
build-server:
	@echo "Building Server..."
	@test -n "$(BIN_DIR)" && mkdir -p "$(BIN_DIR)"
	go build $(LDFLAGS) -o "$(BIN_DIR)/server" ./cmd/server

# Build multi-language worker
build-worker:
	@echo "Building Worker..."
	@test -n "$(BIN_DIR)" && mkdir -p "$(BIN_DIR)"
	go build $(LDFLAGS) -o "$(BIN_DIR)/worker" ./cmd/worker

# Native worker runs analyses in this subprocess (Docker images build it separately).
build-runner:
	@echo "Building analysis runner..."
	@test -n "$(BIN_DIR)" && mkdir -p "$(BIN_DIR)"
	go build $(LDFLAGS) -o "$(BIN_DIR)/analyze-runner" ./cmd/analyze-runner

# Run tests (unit only, no external dependencies)
test:
	@echo "Running unit tests..."
	go test -v ./pkg/... ./internal/...

# ===== Test Commands =====

# Unit tests only (no external dependencies)
test-unit:
	@echo "Running unit tests..."
	go test -v -count=1 ./pkg/... ./internal/...

# Integration tests (requires running API server + infrastructure)
test-integration:
	@echo "Running integration tests..."
	TEST_INTEGRATION=1 go test -v -count=1 -timeout 5m ./tests/integration/...

# Integration canary: 起一次性隔离依赖栈，跑 fail-closed canary，再焚毁栈。
# 证明高层测试能真正起依赖并见红绿（test-system slice 0）。
test-canary:
	@scripts/test-stack.sh up
	@bash -c 'eval "$$(scripts/test-stack.sh env)"; go test -tags=integration -count=1 -run Canary -v ./tests/integration/...'; \
		status=$$?; scripts/test-stack.sh down; exit $$status

# 隔离全栈集成 e2e: 起一次性隔离全栈（数据依赖 + server + worker，server 自带 seed）→
# 跑 tests/integration 全量（含 API e2e: asset_auth 等）→ 焚毁。自给自足、不依赖外部 deployed 栈，
# 适合 CI nightly（test-system audit backlog 项3，task 202606091316）。
test-stack-e2e:
	@scripts/test-stack.sh up-full
	@bash -c 'eval "$$(scripts/test-stack.sh env-full)"; go test -tags=integration -count=1 -timeout 10m ./tests/integration/...'; \
		status=$$?; scripts/test-stack.sh down; exit $$status

# E2E tests (requires full deployment + sample data)
test-e2e:
	@echo "Running E2E tests..."
	TEST_E2E=1 go test -v -count=1 -timeout 10m ./tests/e2e/...

# All Go tests
test-all:
	@echo "Running all tests..."
	TEST_INTEGRATION=1 TEST_E2E=1 go test -v -count=1 -timeout 15m ./...

# Test coverage report
test-coverage:
	@echo "Generating coverage report..."
	@mkdir -p .tmp
	go test -coverprofile=.tmp/coverage.out -covermode=atomic ./pkg/... ./internal/...
	go tool cover -html=.tmp/coverage.out -o .tmp/coverage.html
	@echo "Coverage report: .tmp/coverage.html"

# Frontend tests
test-frontend:
	@echo "Running frontend tests..."
	cd web/app && npm test

# ===== Benchmark Commands =====

# Benchmark packages
BENCH_PKGS = ./pkg/analyzer/golang/ ./pkg/graph/neo4j/ ./pkg/rag/ ./pkg/agent/ ./pkg/api/middleware/

# Run all unit benchmarks (no infrastructure needed)
bench:
	@echo "Running unit benchmarks..."
	@mkdir -p .tmp
	go test -bench=. -benchmem -count=3 -timeout=20m $(BENCH_PKGS) | tee .tmp/bench_latest.txt

# Run benchmarks for a specific package (usage: make bench-pkg PKG=./pkg/rag/)
bench-pkg:
	@echo "Running benchmarks for $(PKG)..."
	go test -bench=. -benchmem -count=5 -timeout=10m $(PKG)

# Save current benchmarks as baseline
bench-baseline:
	@echo "Saving benchmark baseline..."
	@mkdir -p docs/perf/benchmarks/reporting .tmp
	go test -bench=. -benchmem -count=5 -timeout=30m $(BENCH_PKGS) > docs/perf/benchmarks/reporting/baseline.txt 2>&1
	@echo "Baseline saved to docs/perf/benchmarks/reporting/baseline.txt"

# Compare benchmarks against baseline
bench-compare:
	@echo "Comparing against baseline..."
	@if [ ! -f docs/perf/benchmarks/reporting/baseline.txt ]; then echo "No baseline found. Run 'make bench-baseline' first."; exit 1; fi
	@mkdir -p .tmp
	go test -bench=. -benchmem -count=5 -timeout=20m $(BENCH_PKGS) > .tmp/bench_current.txt 2>&1
	benchstat docs/perf/benchmarks/reporting/baseline.txt .tmp/bench_current.txt

# One-click benchmark + Markdown report
bench-report:
	@bash scripts/bench-report.sh

# Benchmark report with baseline comparison
bench-report-compare:
	@bash scripts/bench-report.sh --compare --count 5

# Run analyzer benchmarks with CPU/memory profiling
bench-analyzer-profile:
	@echo "Running analyzer benchmarks with profiling..."
	@mkdir -p .tmp/profiles
	go test -bench=BenchmarkFullAnalysisPipeline -benchmem -count=1 \
		-cpuprofile=.tmp/profiles/cpu.out \
		-memprofile=.tmp/profiles/mem.out \
		./pkg/analyzer/golang/
	@echo ""
	@echo "View CPU profile: go tool pprof -http=:8081 .tmp/profiles/cpu.out"
	@echo "View memory profile: go tool pprof -http=:8082 .tmp/profiles/mem.out"

# Run integration benchmarks (requires infrastructure)
bench-integration:
	@echo "Running integration benchmarks..."
	go test -bench=. -benchmem -tags=integration -count=1 -timeout=30m ./docs/perf/benchmarks/layer3_integration/...

# Run k6 load tests (requires running server + env vars)
bench-load:
	@echo "Running k6 load tests..."
	k6 run --env API_URL=$${API_URL:-http://localhost:8080} docs/perf/benchmarks/layer2_load/scripts/mixed_workload.js

# Run k6 graph query load test
bench-load-graph:
	k6 run --env API_URL=$${API_URL:-http://localhost:8080} docs/perf/benchmarks/layer2_load/scripts/graph_queries.js

# Capture pprof profiles from running server (requires -tags pprof build)
bench-profile:
	@echo "Capturing pprof profiles..."
	@bash docs/perf/benchmarks/profiling/profile.sh

# Check for benchmark regressions (CI use)
bench-regression:
	@bash docs/perf/benchmarks/ci/bench_regression.sh

# === Layer 4: Capacity Discovery (see docs/perf/benchmarks/layer4_capacity/README.md) ===

# Download the 5 OSS corpus repos and bundle as ZIP
fetch-corpus:
	@bash docs/perf/benchmarks/layer4_capacity/scripts/fetch-corpus.sh

# Register test user + batch-create N projects/lang + real ZIP upload.
# Writes .env.capacity (source before running k6 capacity-* targets).
setup-projects:
	@bash docs/perf/benchmarks/layer4_capacity/scripts/setup-projects.sh

# Scenario A — Storage capacity (project upload ramp-up)
capacity-A:
	k6 run --env API_URL=$${API_URL:-http://localhost:8080} docs/perf/benchmarks/layer4_capacity/scripts/capacity_a_storage.js

# Scenario B — Single-language KG analysis concurrency (set LANGUAGE=go|java|rust)
capacity-B:
	@test -n "$(LANGUAGE)" || (echo "Usage: make capacity-B LANGUAGE=go|java|rust" && exit 2)
	k6 run --env API_URL=$${API_URL:-http://localhost:8080} --env LANGUAGE=$(LANGUAGE) docs/perf/benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js

# Scenario C — Multi-language mixed concurrency
capacity-C:
	k6 run --env API_URL=$${API_URL:-http://localhost:8080} docs/perf/benchmarks/layer4_capacity/scripts/capacity_c_mixed.js

# Scenario D — Soak (long-duration stability; SOAK_HOURS defaults to 12)
capacity-D:
	k6 run --env API_URL=$${API_URL:-http://localhost:8080} --env SOAK_HOURS=$${SOAK_HOURS:-12} --env SOAK_TARGET_VUS=$${SOAK_TARGET_VUS:-4} docs/perf/benchmarks/layer4_capacity/scripts/capacity_d_soak.js

# Knee detection on an exported time-series CSV (ARGS for passing flags)
detect-knee:
	@test -n "$(ARGS)" || (echo "Usage: make detect-knee ARGS='--input run.csv --primary-col pending_jobs'" && exit 2)
	python3 docs/perf/benchmarks/layer4_capacity/scripts/detect-knee.py $(ARGS)

# Run linter
lint:
	@echo "Running linter..."
	@which golangci-lint > /dev/null || (echo "Installing golangci-lint..." && go install github.com/golangci/golangci-lint/cmd/golangci-lint@latest)
	golangci-lint run ./...

# Clean build artifacts
clean:
	@echo "Cleaning..."
	test -n "$(BIN_DIR)" && rm -rf -- "$(BIN_DIR)"
	go clean -cache

# ===== M4: Development Commands =====

# Run API server locally (requires infrastructure)
run-server:
	@echo "Starting API server..."
	go run ./cmd/server

# Start infrastructure services (PostgreSQL, Neo4j, MinIO)
docker-up:
	@echo "Starting infrastructure services..."
	"$(COMPOSE_WRAPPER)" -f "$(COMPOSE_FILE)" up -d postgres neo4j minio

# Start all services including API server
docker-up-all:
	@echo "Starting all services..."
	"$(COMPOSE_WRAPPER)" -f "$(COMPOSE_FILE)" up -d

# Stop all Docker services
docker-down:
	@echo "Stopping Docker services..."
	"$(COMPOSE_WRAPPER)" -f "$(COMPOSE_FILE)" down

# View Docker logs
docker-logs:
	"$(COMPOSE_WRAPPER)" -f "$(COMPOSE_FILE)" logs -f

# Build Docker images
docker-build:
	@echo "Building Docker images..."
	"$(COMPOSE_WRAPPER)" -f "$(COMPOSE_FILE)" build

# ===== Quick analysis commands =====
analyze-go:
	@test -n "$(SOURCE_DIR)" || (echo "SOURCE_DIR is required and must point outside the repository" >&2; exit 1)
	go run ./cmd/cli -lang=go -dir="$(SOURCE_DIR)" -pattern=./... -format=text

analyze-java:
	@test -n "$(SOURCE_DIR)" || (echo "SOURCE_DIR is required and must point outside the repository" >&2; exit 1)
	go run ./cmd/cli -lang=java -dir="$(SOURCE_DIR)" -format=text

# Development server (web visualizer)
serve-visualizer:
	@echo "Starting web visualizer on http://localhost:8000"
	@cd web/visualizer && python3 -m http.server 8000

# Install dependencies
deps:
	@echo "Installing dependencies..."
	go mod download
	go mod tidy

# Show help
help:
	@echo "Code Scalpel Build Commands:"
	@echo ""
	@echo "  make build          - Build all binaries"
	@echo "  make build-cli      - Build CLI tool only"
	@echo "  make build-server   - Build API server only"
	@echo "  make test           - Run all tests"
	@echo "  make lint           - Run linter"
	@echo "  make gate           - Run local quality gate"
	@echo "  make hooks          - Install versioned Git hooks"
	@echo "  make clean          - Clean build artifacts"
	@echo ""
	@echo "M4 Development Commands:"
	@echo "  make run-server     - Run API server locally"
	@echo "  make docker-up      - Start infrastructure (PG, Neo4j, MinIO)"
	@echo "  make docker-up-all  - Start all services including API"
	@echo "  make docker-down    - Stop all Docker services"
	@echo "  make docker-logs    - View Docker logs"
	@echo "  make docker-build   - Build Docker images"
	@echo ""
	@echo "Analysis Commands:"
	@echo "  make analyze-go     - Run Go analysis on sample project"
	@echo "  make analyze-java   - Run Java analysis on test data"
	@echo "  make serve-visualizer - Start web visualizer server"
	@echo ""
	@echo "Test Commands:"
	@echo "  make test-unit        - Run unit tests (no dependencies)"
	@echo "  make test-integration - Run integration tests (needs server)"
	@echo "  make test-e2e         - Run E2E tests (needs full deployment)"
	@echo "  make test-all         - Run all tests"
	@echo "  make test-coverage    - Generate coverage report"
	@echo "  make test-frontend    - Run frontend tests"
	@echo ""
	@echo "  make deps           - Install dependencies"
	@echo ""
	@echo "Benchmark Commands:"
	@echo "  make bench                - Run all unit benchmarks (count=3)"
	@echo "  make bench-pkg PKG=./x/   - Benchmark specific package (count=5)"
	@echo "  make bench-report         - One-click benchmark + Markdown report"
	@echo "  make bench-report-compare - Benchmark report with baseline comparison"
	@echo "  make bench-baseline       - Save benchmark baseline"
	@echo "  make bench-compare        - Compare with baseline (benchstat)"
	@echo "  make bench-analyzer-profile - Analyzer benchmark with CPU/mem profiling"
	@echo "  make bench-integration    - Integration benchmarks (needs infra)"
	@echo "  make bench-load           - k6 mixed load test (needs server)"
	@echo "  make bench-load-graph     - k6 graph query load test"
	@echo "  make bench-profile        - Capture pprof profiles from server"
	@echo "  make bench-regression     - CI regression check"
	@echo ""
	@echo "  make help           - Show this help"
