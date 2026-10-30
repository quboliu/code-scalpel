#!/usr/bin/env bash

# Code Scalpel 部署路径的单一事实源。
# 本文件供 scripts/compose.sh 和 backend/ops/common.sh source，不单独执行。

CS_PATHS_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CS_REPO_ROOT="$(realpath "$CS_PATHS_SCRIPT_DIR/..")"
CS_DEFAULT_BUILD_ROOT="${XDG_STATE_HOME:-$HOME/.local/state}/code-scalpel-build"

if [ -n "${CS_WORKSPACE_ROOT:-}" ]; then
  CS_WORKSPACE_ROOT="$(realpath -m "$CS_WORKSPACE_ROOT")"
else
  CS_WORKSPACE_ROOT="$CS_REPO_ROOT"
fi

case "$CS_REPO_ROOT" in
  "$CS_WORKSPACE_ROOT"|"$CS_WORKSPACE_ROOT"/*) ;;
  *)
    echo "错误：CS_WORKSPACE_ROOT 必须包含当前 Code Scalpel 仓库。" >&2
    echo "  workspace: $CS_WORKSPACE_ROOT" >&2
    echo "  repository: $CS_REPO_ROOT" >&2
    return 1 2>/dev/null || exit 1
    ;;
esac

# 配置必须使用绝对路径，避免因调用目录改变而写入其它位置。
case "${CS_BUILD_ROOT:-$CS_DEFAULT_BUILD_ROOT}" in
  /*) ;;
  *) echo "错误：CS_BUILD_ROOT 必须是绝对路径。" >&2; return 1 2>/dev/null || exit 1 ;;
esac
CS_BUILD_ROOT="$(realpath -m "${CS_BUILD_ROOT:-$CS_DEFAULT_BUILD_ROOT}")"
# BUILD 与整个源码工作区必须互不包含；realpath 同时处理软链接逃逸。
case "$CS_BUILD_ROOT/" in
  "$CS_WORKSPACE_ROOT/"*) echo "错误：BUILD 根不得位于源码工作区内。" >&2; return 1 2>/dev/null || exit 1 ;;
esac
case "$CS_WORKSPACE_ROOT/" in
  "$CS_BUILD_ROOT/"*) echo "错误：BUILD 根不得包含源码工作区。" >&2; return 1 2>/dev/null || exit 1 ;;
esac
if [ "$CS_BUILD_ROOT" = / ]; then
  echo "错误：BUILD 根不得是文件系统根目录。" >&2
  return 1 2>/dev/null || exit 1
fi
CS_EXPECTED_PROJECT_BUILD_ROOT="$CS_BUILD_ROOT/projs/code-scalpel"
case "${CS_PROJECT_BUILD_ROOT:-$CS_EXPECTED_PROJECT_BUILD_ROOT}" in
  /*) ;;
  *) echo "错误：CS_PROJECT_BUILD_ROOT 必须是绝对路径。" >&2; return 1 2>/dev/null || exit 1 ;;
esac
CS_PROJECT_BUILD_ROOT="$(realpath -m "${CS_PROJECT_BUILD_ROOT:-$CS_EXPECTED_PROJECT_BUILD_ROOT}")"
case "$CS_PROJECT_BUILD_ROOT" in
  "$CS_BUILD_ROOT"/*) ;;
  *) echo "错误：项目 BUILD 根必须位于 CS_BUILD_ROOT 内。" >&2; return 1 2>/dev/null || exit 1 ;;
esac

CS_TMP_DIR="$(realpath -m "${CS_TMP_DIR:-$CS_PROJECT_BUILD_ROOT/tmp}")"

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

cs_resolve_build_path() {
  local raw_path=$1
  if [[ "$raw_path" = /* ]]; then
    realpath -m "$raw_path"
  else
    realpath -m "$CS_PROJECT_BUILD_ROOT/$raw_path"
  fi
}

cs_require_build_path() {
  local variable_name=$1
  local raw_path=$2
  local resolved
  resolved="$(cs_resolve_build_path "$raw_path")"
  case "$resolved" in
    "$CS_PROJECT_BUILD_ROOT"|"$CS_PROJECT_BUILD_ROOT"/*)
      printf '%s\n' "$resolved"
      ;;
    *)
      echo "错误：$variable_name 越出 Code Scalpel 的 BUILD 边界。" >&2
      echo "  project build root: $CS_PROJECT_BUILD_ROOT" >&2
      echo "  configured: $raw_path" >&2
      echo "  resolved: $resolved" >&2
      return 1
      ;;
  esac
}

# Aranya 只允许把版本化源码或部署配置只读挂入容器。新增项必须同时更新路径测试；
# secret、fixture、cache 与任何可变状态都不属于此 allowlist。
cs_is_allowed_aranya_bind() {
  local source_path=$1
  local container_path=$2
  case "$source_path:$container_path" in
    "$CS_REPO_ROOT:/workspace"|\
    "$CS_REPO_ROOT/backend:/workspace"|\
    "$CS_REPO_ROOT/backend/deployments/grafana/provisioning:/etc/grafana/provisioning"|\
    "$CS_REPO_ROOT/backend/deployments/grafana/dashboards:/var/lib/grafana/dashboards"|\
    "$CS_REPO_ROOT/backend/deployments/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml"|\
    "$CS_REPO_ROOT/backend/deployments/perf-prometheus.yml:/etc/prometheus/prometheus.yml"|\
    "$CS_REPO_ROOT/backend/deployments/reverse-proxy/dev/Caddyfile:/etc/caddy/Caddyfile")
      return 0
      ;;
  esac
  return 1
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
  CS_JOERN_CACHE_DIR \
  CS_API_KEY_FILE \
  CS_BACKUP_DIR \
  CS_TMP_DIR; do
  if [ -n "${!cs_path_variable:-}" ]; then
    if ! cs_resolved_path="$(cs_require_build_path "$cs_path_variable" "${!cs_path_variable}")"; then
      return 1 2>/dev/null || exit 1
    fi
    printf -v "$cs_path_variable" '%s' "$cs_resolved_path"
    export "$cs_path_variable"
  fi
done

for cs_path_variable in CS_FRONTEND_DIR; do
  if [ -n "${!cs_path_variable:-}" ]; then
    if ! cs_resolved_path="$(cs_require_workspace_path "$cs_path_variable" "${!cs_path_variable}")"; then
      return 1 2>/dev/null || exit 1
    fi
    printf -v "$cs_path_variable" '%s' "$cs_resolved_path"
    export "$cs_path_variable"
  fi
done

export CS_REPO_ROOT CS_WORKSPACE_ROOT CS_BUILD_ROOT CS_PROJECT_BUILD_ROOT CS_TMP_DIR
