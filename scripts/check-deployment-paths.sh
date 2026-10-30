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

if rg -n '/home/[^/]+/WorkSpace/(Aranya|BUILD)/|/opt/code-scalpel' \
  "$CS_REPO_ROOT/Makefile" \
  "$CS_REPO_ROOT/backend/deployments" \
  "$CS_REPO_ROOT/backend/ops" \
  "$CS_REPO_ROOT/backend/scripts" \
  "$CS_REPO_ROOT/frontend/docker-compose.yml" \
  --glob 'Makefile' --glob '*.yml' --glob '*.yaml' --glob '*.sh' --glob '*.service' \
  --glob '!**/*.md' --glob '!**/agentic/**'; then
  echo "错误：活跃部署面仍包含 Aranya 绝对运行路径或 /opt/code-scalpel 旧路径。" >&2
  exit 1
fi

if rg -n 'source:[[:space:]]+.*(\.data|data/code-scalpel)' \
  "$CS_REPO_ROOT/backend/deployments" \
  "$CS_REPO_ROOT/frontend/docker-compose.yml" \
  --glob '*.yml' --glob '*.yaml'; then
  echo "错误：Compose 仍包含仓库相对或旧 data bind。" >&2
  exit 1
fi

if [ -e "$CS_REPO_ROOT/backend/.api_key" ] || [ -L "$CS_REPO_ROOT/backend/.api_key" ]; then
  echo "错误：backend/.api_key 属于本机 secret，必须放在项目 BUILD secrets/，不得留在 Aranya。" >&2
  exit 1
fi

if rg -n --pcre2 \
  '^(?!\s*#)(?!\s*echo\b).*\bdocker\s+compose\b.*\b(up|create|run|build|start|restart)\b' \
  "$CS_REPO_ROOT/Makefile" \
  "$CS_REPO_ROOT/backend/Makefile" \
  "$CS_REPO_ROOT/backend/ops" \
  "$CS_REPO_ROOT/backend/scripts" \
  "$CS_REPO_ROOT/backend/docs/perf/suite" \
  "$CS_REPO_ROOT/frontend" \
  --glob 'Makefile' --glob '*.sh' --glob '!**/node_modules/**' --glob '!**/agentic/**'; then
  echo "错误：正式入口仍直接创建/构建 Compose 资源，必须改走 scripts/compose.sh。" >&2
  exit 1
fi

if rg -n --pcre2 \
  '^\s*docker\s+compose\b.*\b(up|create|run|build|start|restart)\b' \
  "$CS_REPO_ROOT/README.md" \
  "$CS_REPO_ROOT/README.zh-CN.md" \
  "$CS_REPO_ROOT/frontend/README.md" \
  "$CS_REPO_ROOT/backend/README.md" \
  "$CS_REPO_ROOT/backend/deployments" \
  "$CS_REPO_ROOT/backend/docs/engineering/docker.md" \
  --glob '*.md' --glob '!**/agentic/**'; then
  echo "错误：正式操作文档仍提供绕过 scripts/compose.sh 的创建/构建命令。" >&2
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

while IFS=$'\t' read -r record_kind name source target read_only; do
  [ -n "$source" ] || continue
  resolved="$(realpath -m "$source")"
  case "$record_kind" in
    working-dir|config-file)
      case "$resolved" in
        "$CS_REPO_ROOT"|"$CS_REPO_ROOT"/*) ;;
        *)
          echo "错误：live $record_kind 越出当前源码仓库：$name -> $resolved" >&2
          live_errors=$((live_errors + 1))
          ;;
      esac
      ;;
    bind)
      live_binds=$((live_binds + 1))
      case "$resolved" in
        "$CS_PROJECT_BUILD_ROOT"|"$CS_PROJECT_BUILD_ROOT"/*) ;;
        "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*)
          if [ "$read_only" != true ]; then
            echo "错误：live Aranya bind 可写：$name $target -> $resolved" >&2
            live_errors=$((live_errors + 1))
          elif ! cs_is_allowed_aranya_bind "$resolved" "$target"; then
            echo "错误：live Aranya bind 不在源码/config allowlist：$name $target -> $resolved" >&2
            live_errors=$((live_errors + 1))
          fi
          ;;
        *)
          echo "错误：live bind 越出源码或项目 BUILD 边界：$name $target -> $resolved" >&2
          live_errors=$((live_errors + 1))
          ;;
      esac
      ;;
  esac
done < <(
  printf '%s' "$inspect_json" | jq -r --arg repo "$CS_REPO_ROOT" '
    .[] |
    select(((.Config.Labels["com.docker.compose.project.working_dir"] // "") | startswith($repo))) |
    .Name as $name |
    (["working-dir", ($name | ltrimstr("/")),
      (.Config.Labels["com.docker.compose.project.working_dir"] // ""), "-", "n/a"] | @tsv),
    ((.Config.Labels["com.docker.compose.project.config_files"] // "") |
      split(",")[]? | select(length > 0) |
      ["config-file", ($name | ltrimstr("/")), ., "-", "n/a"] | @tsv),
    (.Mounts[]? | select(.Type == "bind") |
      ["bind", ($name | ltrimstr("/")), .Source, .Destination,
       ((if has("RW") then (.RW | not) else false end) | tostring)] | @tsv)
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
