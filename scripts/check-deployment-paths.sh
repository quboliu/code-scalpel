#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deployment-paths.sh
source "$SCRIPT_DIR/deployment-paths.sh"

live_check=0
if [ "${1:-}" = --live ]; then
  live_check=1
  shift
fi
if [ "$#" -ne 0 ]; then
  echo "用法：$0 [--live]" >&2
  exit 2
fi

if rg -n '/home/[^/]+/|/opt/code-scalpel' \
  "$CS_REPO_ROOT/Makefile" \
  "$CS_REPO_ROOT/backend/deployments" \
  "$CS_REPO_ROOT/backend/ops" \
  "$CS_REPO_ROOT/backend/scripts" \
  "$CS_REPO_ROOT/frontend/docker-compose.yml" \
  --glob 'Makefile' --glob '*.yml' --glob '*.yaml' --glob '*.sh' --glob '*.service' \
  --glob '!**/*.md' --glob '!**/agentic/**'; then
  echo "错误：活跃部署面仍包含开发者主目录或 /opt/code-scalpel 硬编码。" >&2
  exit 1
fi

# 仅用于 Compose config 解析，不会启动服务或输出占位值。
export FRONTEND_DEPS_IMAGE=path-audit-placeholder
export NEO4J_PASSWORD=path-audit-placeholder
export MINIO_ROOT_PASSWORD=path-audit-placeholder
export MINIO_SECRET_KEY=path-audit-placeholder
export CORS_ALLOWED_ORIGINS=https://path-audit.invalid
export JWT_SECRET=path-audit-placeholder-value-at-least-thirty-two-bytes
export HOCUSPOCUS_JWT_SECRET=path-audit-placeholder-value-at-least-thirty-two-bytes
export INTERNAL_TOKEN=path-audit-placeholder-value-at-least-thirty-two-bytes
export GRAFANA_ADMIN_PASSWORD=path-audit-placeholder

compose=("$SCRIPT_DIR/compose.sh")
deploy="$CS_REPO_ROOT/backend/deployments"
base="$deploy/docker-compose.yml"

check_one() {
  local label=$1
  shift
  echo "==> $label"
  CS_COMPOSE_AUDIT_ONLY=1 "${compose[@]}" --profile '*' "$@" config
}

check_one main -f "$base"
check_one cody-verify -f "$deploy/docker-compose.cody-verify.yml"
check_one csui -f "$deploy/docker-compose.csui.yml"
check_one doctmpl-verify -f "$deploy/docker-compose.doctmpl-verify.yml"
check_one drawv3-smoke -f "$deploy/docker-compose.drawv3-smoke.yml"
check_one perf -f "$deploy/docker-compose.perf.yml"
check_one studio-verify -f "$deploy/docker-compose.studio-verify.yml"
check_one test-deps -f "$deploy/docker-compose.test-deps.yml"
check_one test-full -f "$deploy/docker-compose.test-deps.yml" -f "$deploy/docker-compose.test-stack.yml"
check_one ha -f "$base" -f "$deploy/docker-compose.ha.yml"
check_one prod -f "$base" -f "$deploy/docker-compose.prod.yml"
check_one frontend-cache -f "$base" -f "$deploy/docker-compose.frontend-cache.yml"
check_one spike -f "$deploy/docker/docker-compose.spike.yml"
check_one edge -f "$deploy/reverse-proxy/dev/docker-compose.edge.yml"
check_one frontend -f "$CS_REPO_ROOT/frontend/docker-compose.yml"

if [ "$live_check" -ne 1 ]; then
  echo "静态部署路径矩阵通过。"
  exit 0
fi

container_ids="$(docker ps -aq)"
if [ -z "$container_ids" ]; then
  echo "错误：--live 要求检查运行产物，但 Docker 中没有容器。" >&2
  exit 1
fi

inspect_json="$(docker inspect $container_ids)"
project_count="$(printf '%s' "$inspect_json" | jq --arg repo "$CS_REPO_ROOT" \
  '[.[] | select(((.Config.Labels["com.docker.compose.project.working_dir"] // "") | startswith($repo)))] | length')"
if [ "$project_count" -eq 0 ]; then
  echo "错误：未找到当前仓库的 Compose 容器。" >&2
  exit 1
fi

live_errors=0
live_binds=0
live_volumes=0

while IFS=$'\t' read -r record_kind name source target; do
  [ -n "$source" ] || continue
  resolved="$(realpath -m "$source")"
  case "$resolved" in
    "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*) ;;
    *)
      echo "错误：live $record_kind 越界：$name $target -> $resolved" >&2
      live_errors=$((live_errors + 1))
      ;;
  esac
  if [ "$record_kind" = bind ]; then
    live_binds=$((live_binds + 1))
  fi
done < <(
  printf '%s' "$inspect_json" | jq -r --arg repo "$CS_REPO_ROOT" '
    .[] |
    select(((.Config.Labels["com.docker.compose.project.working_dir"] // "") | startswith($repo))) |
    .Name as $name |
    (["working-dir", ($name | ltrimstr("/")),
      (.Config.Labels["com.docker.compose.project.working_dir"] // ""), "-"] | @tsv),
    ((.Config.Labels["com.docker.compose.project.config_files"] // "") |
      split(",")[]? | select(length > 0) |
      ["config-file", ($name | ltrimstr("/")), ., "-"] | @tsv),
    (.Mounts[]? | select(.Type == "bind") |
      ["bind", ($name | ltrimstr("/")), .Source, .Destination] | @tsv)
  '
)

while IFS=$'\t' read -r name volume_name source target; do
  [ -n "$name" ] || continue
  live_volumes=$((live_volumes + 1))
  echo "错误：项目容器仍有 Docker volume mount：$name $target ($volume_name, $source)" >&2
  live_errors=$((live_errors + 1))
done < <(
  printf '%s' "$inspect_json" | jq -r --arg repo "$CS_REPO_ROOT" '
    .[] |
    select(((.Config.Labels["com.docker.compose.project.working_dir"] // "") | startswith($repo))) |
    .Name as $name |
    .Mounts[]? | select(.Type == "volume") |
    [($name | ltrimstr("/")), .Name, .Source, .Destination] | @tsv
  '
)

if [ "$live_errors" -ne 0 ]; then
  echo "live 部署路径审计失败：$live_errors 个问题。" >&2
  exit 1
fi

echo "live 部署路径审计通过：containers=$project_count binds=$live_binds volumes=$live_volumes"
