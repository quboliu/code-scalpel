#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deployment-paths.sh
source "$SCRIPT_DIR/deployment-paths.sh"

if ! command -v docker >/dev/null 2>&1; then
  echo "错误：未找到 docker。" >&2
  exit 1
fi
if ! command -v jq >/dev/null 2>&1; then
  echo "错误：未找到 jq，无法执行部署路径硬门。" >&2
  exit 1
fi

compose_global_args=()
compose_command=""
compose_command_args=()

while [ "$#" -gt 0 ]; do
  case "$1" in
    attach|build|commit|config|cp|create|down|events|exec|export|images|kill|logs|ls|pause|port|ps|publish|pull|push|restart|rm|run|scale|start|stats|stop|top|unpause|up|version|volumes|wait|watch)
      compose_command=$1
      shift
      compose_command_args=("$@")
      break
      ;;
    *)
      compose_global_args+=("$1")
      shift
      ;;
  esac
done

if [ -z "$compose_command" ]; then
  echo "用法：$0 [docker compose 全局参数] <command> [command args...]" >&2
  exit 2
fi

has_compose_file=0
for compose_arg in "${compose_global_args[@]}"; do
  case "$compose_arg" in
    -f|--file|--file=*) has_compose_file=1 ;;
  esac
done
if [ "$has_compose_file" -eq 0 ]; then
  compose_global_args=(-f "$CS_REPO_ROOT/backend/deployments/docker-compose.yml" "${compose_global_args[@]}")
fi

case "$compose_command" in
  up|run|create) prepare_data_dirs=1 ;;
  *) prepare_data_dirs=0 ;;
esac

compose_tmp_dir="$CS_TMP_DIR/compose"
mkdir -p "$compose_tmp_dir"
config_error_file="$(mktemp -p "$compose_tmp_dir" compose-config-error.XXXXXX)"
cleanup() {
  rm -f "$config_error_file"
}
trap cleanup EXIT

if ! compose_json="$(docker compose "${compose_global_args[@]}" config --format json 2>"$config_error_file")"; then
  echo "错误：Compose 配置无法解析。" >&2
  sed -n '1,80p' "$config_error_file" >&2
  exit 1
fi

path_count=0
bind_count=0
volume_count=0
created_count=0
error_count=0

while IFS=$'\t' read -r path_kind service source target create_host_path read_only; do
  [ -n "$source" ] || continue
  case "$source" in
    docker-image://*|service:*|target:*|http://*|https://*) continue ;;
  esac

  path_count=$((path_count + 1))
  lexical="$(realpath -ms "$source")"
  resolved="$(realpath -m "$source")"
  case "$resolved" in
    "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*|"$CS_PROJECT_BUILD_ROOT"|"$CS_PROJECT_BUILD_ROOT"/*) ;;
    *)
      echo "错误：Compose $path_kind 越出源码或项目 BUILD 边界：$service" >&2
      echo "  configured: $source" >&2
      echo "  resolved: $resolved" >&2
      error_count=$((error_count + 1))
      continue
      ;;
  esac

  case "$lexical" in
    "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*)
      case "$resolved" in
        "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*) ;;
        *)
          echo "错误：Aranya 路径不得通过软链接跨到其它边界：$service" >&2
          echo "  configured: $source" >&2
          echo "  resolved: $resolved" >&2
          error_count=$((error_count + 1))
          continue
          ;;
      esac
      ;;
    "$CS_PROJECT_BUILD_ROOT"|"$CS_PROJECT_BUILD_ROOT"/*)
      case "$resolved" in
        "$CS_PROJECT_BUILD_ROOT"|"$CS_PROJECT_BUILD_ROOT"/*) ;;
        *)
          echo "错误：BUILD 路径不得通过软链接跨到其它边界：$service" >&2
          echo "  configured: $source" >&2
          echo "  resolved: $resolved" >&2
          error_count=$((error_count + 1))
          continue
          ;;
      esac
      ;;
  esac

  if [ "$path_kind" = bind ]; then
    bind_count=$((bind_count + 1))
    if [ "$create_host_path" != false ]; then
      echo "错误：bind source 必须显式设置 create_host_path: false：$service -> $target" >&2
      error_count=$((error_count + 1))
    fi

    case "$resolved" in
      "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*)
        if [ "$read_only" != true ]; then
          echo "错误：Aranya 源码 bind 必须只读；可变状态必须写入项目 BUILD：$service -> $target" >&2
          error_count=$((error_count + 1))
        elif ! cs_is_allowed_aranya_bind "$resolved" "$target"; then
          echo "错误：Aranya 只读 bind 不在版本化源码/config allowlist：$service -> $target" >&2
          echo "  resolved: $resolved" >&2
          error_count=$((error_count + 1))
        fi
        ;;
    esac

    if [ ! -e "$source" ] && [ ! -L "$source" ]; then
      if [ "$prepare_data_dirs" -eq 1 ]; then
        case "$resolved" in
          "$CS_PROJECT_BUILD_ROOT"|"$CS_PROJECT_BUILD_ROOT"/*)
            case "$target" in
              /var/lib/postgresql/data|/data|/logs|/prometheus|/grafana|/app/.code-scalpel/memories|/var/lib/grafana|/data1|/data2)
                mkdir -p "$resolved"
                created_count=$((created_count + 1))
                echo "已创建受控数据目录：$resolved"
                ;;
              *)
                echo "错误：非持久化数据 bind source 不存在，拒绝伪造：$service $target -> $resolved" >&2
                error_count=$((error_count + 1))
                ;;
            esac
            ;;
          *)
            echo "错误：bind source 不存在，且不允许自动创建：$service -> $resolved" >&2
            error_count=$((error_count + 1))
            ;;
        esac
      fi
    fi
  elif [ ! -e "$source" ] && [ ! -L "$source" ]; then
    echo "错误：Compose $path_kind 路径不存在：$service -> $resolved" >&2
    error_count=$((error_count + 1))
  fi
done < <(
  printf '%s' "$compose_json" | jq -r '
    (
      .services | to_entries[] | .key as $service |
      if ((.value.build? // null) | type) == "object" then
        (.value.build.context? // empty | ["build", $service, ., "-", "n/a", "n/a"] | @tsv),
        ((.value.build.additional_contexts? // {}) | to_entries[]? |
          ["build-context", $service, .value, .key, "n/a", "n/a"] | @tsv)
      elif ((.value.build? // null) | type) == "string" then
        ["build", $service, .value.build, "-", "n/a", "n/a"] | @tsv
      else empty end,
      (.value.env_file[]? |
        (if type == "string" then . else .path end) as $path |
        ["env-file", $service, $path, "-", "n/a", "n/a"] | @tsv),
      (.value.volumes[]? | select(.type == "bind") |
        ["bind", $service, .source, .target,
          ((if (.bind | has("create_host_path")) then .bind.create_host_path else true end) | tostring),
          ((.read_only // false) | tostring)] | @tsv),
      (.value.develop.watch[]?.path? // empty |
        ["watch", $service, ., "-", "n/a", "n/a"] | @tsv)
    ),
    ((.configs // {}) | to_entries[]? | .value.file? // empty |
      ["config-file", "-", ., "-", "n/a", "n/a"] | @tsv),
    ((.secrets // {}) | to_entries[]? | .value.file? // empty |
      ["secret-file", "-", ., "-", "n/a", "n/a"] | @tsv)
  '
)

while IFS=$'\t' read -r service volume_name target; do
  [ -n "$service" ] || continue
  volume_count=$((volume_count + 1))
  echo "错误：禁止 Docker named volume；持久状态必须显式 bind 到项目 BUILD：$service -> $target ($volume_name)" >&2
  error_count=$((error_count + 1))
done < <(
  printf '%s' "$compose_json" | jq -r '
    .services | to_entries[] | .key as $service |
    .value.volumes[]? | select(.type == "volume") |
    [$service, (.source // "anonymous"), .target] | @tsv
  '
)

if [ "$error_count" -ne 0 ]; then
  echo "部署路径硬门失败：$error_count 个问题。" >&2
  exit 1
fi

echo "部署路径硬门通过：paths=$path_count binds=$bind_count volumes=$volume_count created=$created_count workspace=$CS_WORKSPACE_ROOT build=$CS_PROJECT_BUILD_ROOT" >&2

if [ "${CS_COMPOSE_AUDIT_ONLY:-0}" = 1 ]; then
  cleanup
  trap - EXIT
  exit 0
fi

cleanup
trap - EXIT
exec docker compose "${compose_global_args[@]}" "$compose_command" "${compose_command_args[@]}"
