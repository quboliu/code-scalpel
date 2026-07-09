#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

required_golangci_lint="2.12.2"

step() {
  echo
  echo "==> $*"
}

require_golangci_lint() {
  if ! command -v golangci-lint >/dev/null 2>&1; then
    cat >&2 <<MSG
ERROR: golangci-lint ${required_golangci_lint} is required.
Install:
  go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v${required_golangci_lint}
MSG
    exit 1
  fi

  local actual
  actual="$(golangci-lint version | awk '{for (i=1; i<=NF; i++) if ($i == "version") {print $(i+1); exit}}')"
  if [[ "$actual" != "$required_golangci_lint" ]]; then
    cat >&2 <<MSG
ERROR: golangci-lint ${required_golangci_lint} is required, found ${actual:-unknown}.
Install:
  go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v${required_golangci_lint}
MSG
    exit 1
  fi
}

coverage_ratchet() {
  local coverage_file="$1"
  local coverage floor
  coverage="$(go tool cover -func="$coverage_file" | awk '/^total:/ {gsub("%", "", $3); print $3}')"
  floor="$(tr -d '[:space:]' < .github/coverage-floor 2>/dev/null || true)"
  if [[ -z "$coverage" ]]; then
    echo "ERROR: unable to read total coverage from ${coverage_file}" >&2
    exit 1
  fi
  if [[ ! "$floor" =~ ^[0-9]+([.][0-9]+)?$ ]]; then
    echo "ERROR: invalid coverage floor: ${floor:-missing}" >&2
    exit 1
  fi
  echo "Total coverage: ${coverage}% (floor: ${floor}%)"
  if awk -v coverage="$coverage" -v floor="$floor" 'BEGIN { exit !(coverage < floor) }'; then
    echo "ERROR: coverage ${coverage}% dropped below floor ${floor}%." >&2
    exit 1
  fi
}

step "sync Go version"
bash scripts/sync-go-version.sh --check

step "check legacy naming freeze"
bash scripts/check-workbench-naming.sh

step "check OpenAPI drift"
bash scripts/check-openapi-drift.sh

step "go vet"
go vet ./...

step "golangci-lint"
require_golangci_lint
golangci-lint run

step "build binaries"
build_dir="$(mktemp -d)"
trap 'rm -rf "$build_dir"' EXIT
go build -o "$build_dir/server" ./cmd/server
go build -o "$build_dir/worker" ./cmd/worker
go build -o "$build_dir/code-scalpel" ./cmd/cli

step "go test with coverage"
coverage_file="$build_dir/coverage.out"
go test -count=1 -coverprofile="$coverage_file" ./...
coverage_ratchet "$coverage_file"

echo
echo "OK: local gate passed."
echo "Skipped by design: integration-deps, test-e2e, migration replay. Use dedicated integration targets for dependency-backed checks."
