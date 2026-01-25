# Code Scalpel Makefile
# Build and development tasks for the static analysis platform

.PHONY: all build build-cli build-server build-worker-go build-worker-java test lint clean help
.PHONY: run-server docker-up docker-down docker-logs migrate

# Variables
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo "dev")
GIT_COMMIT ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo "unknown")
BUILD_DATE ?= $(shell date -u +"%Y-%m-%dT%H:%M:%SZ")
LDFLAGS = -ldflags "-X main.version=$(VERSION) -X main.gitCommit=$(GIT_COMMIT) -X main.buildDate=$(BUILD_DATE)"

# Output directory
BIN_DIR = bin

# Default target
all: build

# Build all binaries
build: build-cli build-server build-worker-go build-worker-java
	@echo "All binaries built successfully"

# Build CLI tool
build-cli:
	@echo "Building CLI..."
	@mkdir -p $(BIN_DIR)
	go build $(LDFLAGS) -o $(BIN_DIR)/code-scalpel ./cmd/cli

# Build API server
build-server:
	@echo "Building Server..."
	@mkdir -p $(BIN_DIR)
	go build $(LDFLAGS) -o $(BIN_DIR)/server ./cmd/server

# Build Go worker
build-worker-go:
	@echo "Building Go Worker..."
	@mkdir -p $(BIN_DIR)
	go build $(LDFLAGS) -o $(BIN_DIR)/worker-go ./cmd/worker-go

# Build Java worker
build-worker-java:
	@echo "Building Java Worker..."
	@mkdir -p $(BIN_DIR)
	go build $(LDFLAGS) -o $(BIN_DIR)/worker-java ./cmd/worker-java

# Run tests
test:
	@echo "Running tests..."
	go test -v ./...

# Run linter
lint:
	@echo "Running linter..."
	@which golangci-lint > /dev/null || (echo "Installing golangci-lint..." && go install github.com/golangci/golangci-lint/cmd/golangci-lint@latest)
	golangci-lint run ./...

# Clean build artifacts
clean:
	@echo "Cleaning..."
	rm -rf $(BIN_DIR)
	go clean -cache

# ===== M4: Development Commands =====

# Run API server locally (requires infrastructure)
run-server:
	@echo "Starting API server..."
	go run ./cmd/server

# Start infrastructure services (PostgreSQL, Neo4j, MinIO)
docker-up:
	@echo "Starting infrastructure services..."
	cd deployments && docker compose up -d postgres neo4j minio

# Start all services including API server
docker-up-all:
	@echo "Starting all services..."
	cd deployments && docker compose up -d

# Stop all Docker services
docker-down:
	@echo "Stopping Docker services..."
	cd deployments && docker compose down

# View Docker logs
docker-logs:
	cd deployments && docker compose logs -f

# Build Docker images
docker-build:
	@echo "Building Docker images..."
	cd deployments && docker compose build

# ===== Quick analysis commands =====
analyze-go:
	@echo "Analyzing Go sample project..."
	go run ./cmd/cli -lang=go -dir=./sample_project -pattern=./... -format=text

analyze-java:
	@echo "Analyzing Java test data..."
	go run ./cmd/cli -lang=java -dir=./testdata/java -format=text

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
	@echo "  make deps           - Install dependencies"
	@echo "  make help           - Show this help"

