#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MONOREPO_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
# shellcheck source=../../scripts/deployment-paths.sh
source "$MONOREPO_ROOT/scripts/deployment-paths.sh"
IMAGE="${SPIKE_IMAGE:-cs-spike-java:v1.2}"
SNAPSHOT="$(cs_require_build_path SPIKE_SNAPSHOT "${SPIKE_SNAPSHOT:-$CS_PROJECT_BUILD_ROOT/test-results/spike-java/sample.ir.json}")"
ROOT_IN_CONTAINER="/workspace"
OUT_IN_CONTAINER="/output/$(basename "$SNAPSHOT")"
TIMEOUT="${SPIKE_TIMEOUT:-5m}"
TARGET_ROOT="${SPIKE_JAVA_ROOT:-}"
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
  echo "SPIKE_JAVA_ROOT must point to a repository-external source tree mounted in the container" >&2
  exit 1
fi

echo "[spike] image: $IMAGE"
echo "[spike] snapshot: $SNAPSHOT"
echo "[spike] target root: $TARGET_ROOT"

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "[spike] building image: $IMAGE"
  docker build -f "$REPO_ROOT/deployments/docker/worker-java/Dockerfile" -t "$IMAGE" "$REPO_ROOT"
fi

mkdir -p "$(dirname "$SNAPSHOT")"

timeout "$SCRIPT_TIMEOUT" docker run --rm \
  -v "$REPO_ROOT:$ROOT_IN_CONTAINER:ro" \
  -v "$(dirname "$SNAPSHOT"):/output" \
  -w "$ROOT_IN_CONTAINER" \
  "$IMAGE" \
  bash -c "/usr/local/go/bin/go run ./cmd/spike-jdt -root '$TARGET_ROOT' -out '$OUT_IN_CONTAINER' -timeout '$TIMEOUT'"

node_types=$(jq '[.nodes[].type] | unique | length' "$SNAPSHOT")
edge_types=$(jq '[.edges[].type] | unique | length' "$SNAPSHOT")
instantiates=$(jq '[.edges[] | select(.type=="EDGE_TYPE_INSTANTIATES") ] | length' "$SNAPSHOT")
launches=$(jq '[.edges[] | select(.type=="EDGE_TYPE_LAUNCHES") ] | length' "$SNAPSHOT")
captures=$(jq '[.edges[] | select(.type=="EDGE_TYPE_CAPTURES") ] | length' "$SNAPSHOT")
reads=$(jq '[.edges[] | select(.type=="EDGE_TYPE_READS") ] | length' "$SNAPSHOT")
writes=$(jq '[.edges[] | select(.type=="EDGE_TYPE_WRITES") ] | length' "$SNAPSHOT")
references=$(jq '[.edges[] | select(.type=="EDGE_TYPE_REFERENCES") ] | length' "$SNAPSHOT")

if [[ "$node_types" -lt 12 ]]; then
  echo "FAIL: NodeType kinds=$node_types (<12)" >&2
  exit 1
fi
if [[ "$edge_types" -lt 21 ]]; then
  echo "FAIL: EdgeType kinds=$edge_types (<21)" >&2
  exit 1
fi

if [[ "$instantiates" -lt 3 ]]; then
  echo "FAIL: INSTANTIATES=$instantiates (<3)" >&2
  exit 1
fi
if [[ "$launches" -lt 1 ]]; then
  echo "FAIL: LAUNCHES=$launches (<1)" >&2
  exit 1
fi
if [[ "$reads" -lt 2 ]]; then
  echo "FAIL: READS=$reads (<2)" >&2
  exit 1
fi
if [[ "$writes" -lt 1 ]]; then
  echo "FAIL: WRITES=$writes (<1)" >&2
  exit 1
fi
if [[ "$references" -lt 1 ]]; then
  echo "FAIL: REFERENCES=$references (<1)" >&2
  exit 1
fi

if [[ ! -s "$SNAPSHOT" ]]; then
  echo "FAIL: empty snapshot: $SNAPSHOT" >&2
  exit 1
fi

printf '[spike] snapshot: %s\n' "$SNAPSHOT"
printf '[spike] node types: %s\n' "$node_types"
printf '[spike] edge types: %s\n' "$edge_types"
printf '[spike] instantiates: %s\n' "$instantiates"
printf '[spike] launches: %s\n' "$launches"
printf '[spike] reads: %s\n' "$reads"
printf '[spike] writes: %s\n' "$writes"
printf '[spike] references: %s\n' "$references"
printf '[spike] captures: %s\n' "$captures"
