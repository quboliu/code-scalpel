#!/usr/bin/env bash

# Code Scalpel 部署路径的单一事实源。
# 本文件供 scripts/compose.sh 和 backend/ops/common.sh source，不单独执行。

CS_PATHS_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CS_REPO_ROOT="$(realpath "$CS_PATHS_SCRIPT_DIR/..")"

if [ -n "${CS_WORKSPACE_ROOT:-}" ]; then
  CS_WORKSPACE_ROOT="$(realpath -m "$CS_WORKSPACE_ROOT")"
else
  CS_WORKSPACE_ROOT="$(realpath "$CS_REPO_ROOT/..")"
fi

case "$CS_REPO_ROOT" in
  "$CS_WORKSPACE_ROOT"/*) ;;
  *)
    echo "错误：CS_WORKSPACE_ROOT 必须包含当前 Code Scalpel 仓库。" >&2
    echo "  workspace: $CS_WORKSPACE_ROOT" >&2
    echo "  repository: $CS_REPO_ROOT" >&2
    return 1 2>/dev/null || exit 1
    ;;
esac

cs_resolve_workspace_path() {
  local raw_path=$1
  if [[ "$raw_path" = /* ]]; then
    realpath -m "$raw_path"
  else
    realpath -m "$CS_WORKSPACE_ROOT/$raw_path"
  fi
}

cs_require_workspace_path() {
  local variable_name=$1
  local raw_path=$2
  local resolved
  resolved="$(cs_resolve_workspace_path "$raw_path")"
  case "$resolved" in
    "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*)
      printf '%s\n' "$resolved"
      ;;
    *)
      echo "错误：$variable_name 越出当前工作区。" >&2
      echo "  workspace: $CS_WORKSPACE_ROOT" >&2
      echo "  configured: $raw_path" >&2
      echo "  resolved: $resolved" >&2
      return 1
      ;;
  esac
}

# Shell 显式传入的路径先规范化再传给 Compose。未显式设置的变量
# 保持 unset，以便 Compose 仍能从 --env-file 或便携默认值取值。
for cs_path_variable in \
  CS_DATA_DIR \
  CS_SEED_ASSETS_HOST_DIR \
  CS_CODY_DATA_DIR \
  CS_CSUI_DATA_DIR \
  CS_DOCTMPL_DATA_DIR \
  CS_DRAWV3_DATA_DIR \
  CS_HA_DATA_DIR \
  CS_STUDIO_DATA_DIR \
  CS_API_KEY_FILE \
  CS_JOERN_CACHE_DIR \
  CS_FRONTEND_DIR \
  CS_BACKUP_DIR; do
  if [ -n "${!cs_path_variable:-}" ]; then
    if ! cs_resolved_path="$(cs_require_workspace_path "$cs_path_variable" "${!cs_path_variable}")"; then
      return 1 2>/dev/null || exit 1
    fi
    printf -v "$cs_path_variable" '%s' "$cs_resolved_path"
    export "$cs_path_variable"
  fi
done

export CS_REPO_ROOT CS_WORKSPACE_ROOT
