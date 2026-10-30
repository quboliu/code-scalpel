#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deployment-paths.sh
source "$SCRIPT_DIR/deployment-paths.sh"

compose_file="$CS_REPO_ROOT/backend/deployments/docker-compose.yml"
cody_compose="$CS_REPO_ROOT/backend/deployments/docker-compose.cody-verify.yml"
mutable_workspace_compose="$CS_REPO_ROOT/scripts/fixtures/docker-compose.mutable-workspace-bind.yml"
readonly_secret_compose="$CS_REPO_ROOT/scripts/fixtures/docker-compose.readonly-secret-bind.yml"
named_volume_compose="$CS_REPO_ROOT/scripts/fixtures/docker-compose.named-volume.yml"
probe_data_root="$CS_PROJECT_BUILD_ROOT/runtime/.deployment-path-test"
probe_scratch_root="$CS_TMP_DIR/deployment-path-test"
escape_link="$probe_scratch_root/escape"
# 路径测试只验证目录边界，不要求预装生产 seed/Joern 引擎。
export CS_SEED_ASSETS_HOST_DIR="$probe_scratch_root/seed"
export CS_JOERN_CACHE_DIR="$probe_scratch_root/joern"
missing_seed="$CS_PROJECT_BUILD_ROOT/fixtures/.deployment-path-missing-seed"

cleanup() {
  if [ -L "$escape_link" ]; then
    unlink -- "$escape_link"
  fi
  rmdir -- "$CS_SEED_ASSETS_HOST_DIR" "$CS_JOERN_CACHE_DIR" 2>/dev/null || true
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
mkdir -p "$probe_scratch_root" "$CS_SEED_ASSETS_HOST_DIR" "$CS_JOERN_CACHE_DIR"
ln -s /var/lib "$escape_link"

set +e
wrong_build_root_output="$(
  CS_BUILD_ROOT="$CS_REPO_ROOT/build" \
    CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$compose_file" config 2>&1
)"
wrong_build_root_status=$?
wrong_project_root_output="$(
  CS_PROJECT_BUILD_ROOT=/var/lib/code-scalpel-outside \
    CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$compose_file" config 2>&1
)"
wrong_project_root_status=$?
mutable_workspace_output="$(
  CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$mutable_workspace_compose" config 2>&1
)"
mutable_workspace_status=$?
readonly_secret_output="$(
  CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$readonly_secret_compose" config 2>&1
)"
readonly_secret_status=$?
named_volume_output="$(
  CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$named_volume_compose" config 2>&1
)"
named_volume_status=$?
outside_output="$(
  CS_DATA_DIR=/var/lib/code-scalpel-outside \
    CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$compose_file" config 2>&1
)"
outside_status=$?
outside_api_key_output="$(
  CS_API_KEY_FILE="$CS_REPO_ROOT/backend/.gitignore" \
    CS_COMPOSE_AUDIT_ONLY=1 \
    "$SCRIPT_DIR/compose.sh" -f "$cody_compose" config 2>&1
)"
outside_api_key_status=$?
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

if [ "$wrong_build_root_status" -eq 0 ] || ! printf '%s' "$wrong_build_root_output" | rg -q 'BUILD 根不得位于源码工作区内'; then
  echo "错误：源码内 BUILD 根未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$wrong_project_root_status" -eq 0 ] || ! printf '%s' "$wrong_project_root_output" | rg -q '项目 BUILD 根必须位于 CS_BUILD_ROOT 内'; then
  echo "错误：越界项目 BUILD 根未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$mutable_workspace_status" -eq 0 ] || ! printf '%s' "$mutable_workspace_output" | rg -q 'Aranya 源码 bind 必须只读'; then
  echo "错误：Aranya 内可写 bind 未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$readonly_secret_status" -eq 0 ] || ! printf '%s' "$readonly_secret_output" | rg -q '不在版本化源码/config allowlist'; then
  echo "错误：Aranya 内非 allowlist 的只读 secret bind 未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$named_volume_status" -eq 0 ] || ! printf '%s' "$named_volume_output" | rg -q '禁止 Docker named volume'; then
  echo "错误：Docker named volume 未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$outside_status" -eq 0 ] || ! printf '%s' "$outside_output" | rg -q '越出 Code Scalpel 的 BUILD 边界'; then
  echo "错误：绝对外部路径未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$outside_api_key_status" -eq 0 ] || ! printf '%s' "$outside_api_key_output" | rg -q '越出 Code Scalpel 的 BUILD 边界'; then
  echo "错误：Aranya 内 API key 文件未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$escape_status" -eq 0 ] || ! printf '%s' "$escape_output" | rg -q '越出 Code Scalpel 的 BUILD 边界'; then
  echo "错误：symlink 逃逸未被 fail-closed 拒绝。" >&2
  exit 1
fi
if [ "$missing_seed_status" -eq 0 ] || \
  ! printf '%s' "$missing_seed_output" | rg -q '非持久化数据 bind source 不存在' || \
  [ -e "$missing_seed" ] || [ -L "$missing_seed" ]; then
  echo "错误：缺失 seed-assets 未被 fail-closed 拒绝，或被伪造成空目录。" >&2
  exit 1
fi

api_key_source="$(
  docker compose -f "$cody_compose" config --format json \
    | jq -r '.services.server.volumes[] | select(.target == "/app/.api_key") | .source'
)"
if [ "$api_key_source" != "$CS_PROJECT_BUILD_ROOT/secrets/.api_key" ]; then
  echo "错误：验证栈 API key 默认路径未解析到项目 BUILD secrets：$api_key_source" >&2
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
