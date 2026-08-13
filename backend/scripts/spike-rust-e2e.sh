#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MONOREPO_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
# shellcheck source=../../scripts/deployment-paths.sh
source "$MONOREPO_ROOT/scripts/deployment-paths.sh"
IMAGE="${SPIKE_IMAGE:-cs-spike-rust:v1.2}"
SNAPSHOT="$(cs_require_build_path SPIKE_SNAPSHOT "${SPIKE_SNAPSHOT:-$CS_PROJECT_BUILD_ROOT/test-results/spike-rust/sample.ir.json}")"
ROOT_IN_CONTAINER="/workspace"
OUT_IN_CONTAINER="/output/$(basename "$SNAPSHOT")"
TIMEOUT="${SPIKE_TIMEOUT:-5m}"
TARGET_ROOT="${SPIKE_RUST_ROOT:-}"
SCRIPT_TIMEOUT="${SPIKE_SCRIPT_TIMEOUT:-5m}"

if ! command -v docker >/dev/null 2>&1; then
  echo "missing dependency: docker" >&2
  exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "missing dependency: jq" >&2
  exit 1
fi

if [[ -z "$TARGET_ROOT" ]]; then
  echo "SPIKE_RUST_ROOT must point to a repository-external source tree mounted in the container" >&2
  exit 1
fi

echo "[spike] image: $IMAGE"
echo "[spike] snapshot: $SNAPSHOT"
echo "[spike] target root: $TARGET_ROOT"

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "[spike] building image: $IMAGE"
  docker build -f "$REPO_ROOT/deployments/docker/worker-rust/Dockerfile" -t "$IMAGE" "$REPO_ROOT"
fi

mkdir -p "$(dirname "$SNAPSHOT")"

timeout "$SCRIPT_TIMEOUT" docker run --rm \
  -v "$REPO_ROOT:$ROOT_IN_CONTAINER:ro" \
  -v "$(dirname "$SNAPSHOT"):/output" \
  -w "$ROOT_IN_CONTAINER" \
  "$IMAGE" \
  bash -c "/usr/local/go/bin/go run ./cmd/spike-rust -root '$TARGET_ROOT' -out '$OUT_IN_CONTAINER' -timeout '$TIMEOUT'"

node_types=$(jq '[.nodes[].type] | unique | length' "$SNAPSHOT")
edge_types=$(jq '[.edges[].type] | unique | length' "$SNAPSHOT")

if [[ ! -s "$SNAPSHOT" ]]; then
  echo "FAIL: empty snapshot: $SNAPSHOT" >&2
  exit 1
fi

if [[ "$node_types" -lt 10 ]]; then
  echo "FAIL: NodeType kinds=$node_types (<10)" >&2
  exit 1
fi

printf '[spike] snapshot: %s\n' "$SNAPSHOT"
printf '[spike] node types: %s\n' "$node_types"
printf '[spike] edge types: %s\n' "$edge_types"
