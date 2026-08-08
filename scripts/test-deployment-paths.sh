#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deployment-paths.sh
source "$SCRIPT_DIR/deployment-paths.sh"

compose_file="$CS_REPO_ROOT/backend/deployments/docker-compose.yml"
probe_data_root="$CS_WORKSPACE_ROOT/data/.deployment-path-test"
probe_scratch_root="$CS_REPO_ROOT/.scratchpad/deployment-path-test"
escape_link="$probe_scratch_root/escape"
missing_seed="$CS_WORKSPACE_ROOT/data/.deployment-path-missing-seed"

cleanup() {
  if [ -L "$escape_link" ]; then
    unlink -- "$escape_link"
  fi
  rmdir -- "$probe_scratch_root" 2>/dev/null || true
  rmdir -- \
    "$probe_data_root/neo4j/data" \
    "$probe_data_root/neo4j/logs" 2>/dev/null || true
  rmdir -- "$probe_data_root/neo4j" 2>/dev/null || true
  rmdir -- \
    "$probe_data_root/postgres" \
    "$probe_data_root/minio" \
    "$probe_data_root/redis" \
    "$probe_data_root/server-memories" \
    "$probe_data_root/prometheus" \
    "$probe_data_root/grafana" 2>/dev/null || true
  rmdir -- "$probe_data_root" 2>/dev/null || true
}
trap cleanup EXIT

[ ! -e "$probe_data_root" ]
mkdir -p "$probe_scratch_root"
ln -s /var/lib "$escape_link"

set +e
outside_output="$(
  CS_DATA_DIR=/var/lib/code-scalpel-outside \
    CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$compose_file" config 2>&1
)"
outside_status=$?
escape_output="$(
  CS_SEED_ASSETS_HOST_DIR="$escape_link" \
    CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$compose_file" config 2>&1
)"
escape_status=$?
missing_seed_output="$(
  CS_SEED_ASSETS_HOST_DIR="$missing_seed" \
    CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$compose_file" up -d 2>&1
)"
missing_seed_status=$?
set -e

if [ "$outside_status" -eq 0 ] || ! printf '%s' "$outside_output" | rg -q '越出当前工作区'; then
  echo "错误：绝对外部路径未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$escape_status" -eq 0 ] || ! printf '%s' "$escape_output" | rg -q '越出当前工作区'; then
  echo "错误：symlink 逃逸未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$missing_seed_status" -eq 0 ] || \
  ! printf '%s' "$missing_seed_output" | rg -q '非持久化数据 bind source 不存在' || \
  [ -e "$missing_seed" ] || [ -L "$missing_seed" ]; then
  echo "错误：缺失 seed-assets 未被 fail-closed 拒绝，或被伪造成空目录。" >&2
  exit 1
fi

CS_DATA_DIR="$probe_data_root" \
  CS_COMPOSE_AUDIT_ONLY=1 \
  "$SCRIPT_DIR/compose.sh" -f "$compose_file" up -d >/dev/null

for expected_dir in \
  postgres \
  neo4j/data \
  neo4j/logs \
  minio \
  redis \
  server-memories \
  prometheus \
  grafana; do
  [ -d "$probe_data_root/$expected_dir" ]
done

echo "部署路径负向与受控创建测试通过。"
