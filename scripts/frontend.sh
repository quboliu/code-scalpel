#!/usr/bin/env bash
set -Eeuo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/deployment-paths.sh
source "$script_dir/deployment-paths.sh"

frontend_source="$CS_REPO_ROOT/frontend"
frontend_workspace="$(cs_require_build_path CS_FRONTEND_WORKSPACE "$CS_PROJECT_BUILD_ROOT/build/frontend-workspace")"
# 保留词法路径：迁移前该位置可能是指向旧 deps 树的链接。
frontend_node_modules="$frontend_workspace/node_modules"
legacy_frontend_node_modules="$(cs_require_build_path CS_LEGACY_FRONTEND_NODE_MODULES "$CS_PROJECT_BUILD_ROOT/deps/frontend/node_modules")"
# 保留词法路径：迁移前 `.next` 可能是指向旧输出的链接，不能在这里先解引用。
frontend_dist="$frontend_workspace/.next"
legacy_frontend_dist="$(cs_require_build_path CS_LEGACY_FRONTEND_DIST "$CS_PROJECT_BUILD_ROOT/build/frontend-next")"
frontend_lock="$(cs_require_build_path CS_FRONTEND_LOCK "$CS_TMP_DIR/frontend-workspace.lock")"

usage() {
  cat <<'USAGE'
用法：scripts/frontend.sh <setup|prepare|npm-script> [npm-script args...]

在 Code Scalpel 的配置的 BUILD 边界内安装依赖、镜像前端源码并运行 npm script。
`prepare` 只刷新 BUILD 工作区，不执行 npm script。
USAGE
}

command_name="${1:-}"
if [[ -z "$command_name" || "$command_name" == "-h" || "$command_name" == "--help" ]]; then
  usage
  [[ -n "$command_name" ]] && exit 0
  exit 2
fi
shift

if [[ -e "$frontend_source/node_modules" || -L "$frontend_source/node_modules" ]]; then
  echo "错误：frontend/node_modules 必须位于 BUILD，源码树内不应存在实体或兼容链接。" >&2
  exit 1
fi
if [[ -e "$frontend_source/.next" || -L "$frontend_source/.next" ]]; then
  echo "错误：frontend/.next 必须位于 BUILD，源码树内不应存在实体或兼容链接。" >&2
  exit 1
fi

mkdir -p "$frontend_workspace" "$CS_TMP_DIR"
exec {frontend_lock_fd}>"$frontend_lock"
flock "$frontend_lock_fd"

migrate_legacy_frontend_dist() {
  if [[ -L "$frontend_dist" ]]; then
    if [[ "$(realpath "$frontend_dist")" != "$(realpath "$legacy_frontend_dist")" ]]; then
      echo "错误：BUILD 工作区 .next 链接指向非预期位置：$frontend_dist" >&2
      exit 1
    fi
    unlink "$frontend_dist"
  fi

  if [[ -e "$legacy_frontend_dist" || -L "$legacy_frontend_dist" ]]; then
    if [[ -e "$frontend_dist" || -L "$frontend_dist" ]]; then
      echo "错误：新旧 BUILD 前端输出同时存在，拒绝自动覆盖。" >&2
      echo "  current: $frontend_dist" >&2
      echo "  legacy: $legacy_frontend_dist" >&2
      exit 1
    fi
    if [[ -L "$legacy_frontend_dist" || ! -d "$legacy_frontend_dist" ]]; then
      echo "错误：旧 BUILD 前端输出不是预期实体目录：$legacy_frontend_dist" >&2
      exit 1
    fi
    mv "$legacy_frontend_dist" "$frontend_dist"
  fi

  mkdir -p "$frontend_dist"
}

migrate_legacy_frontend_dist

migrate_legacy_frontend_dependencies() {
  if [[ -L "$frontend_node_modules" ]]; then
    if [[ "$(realpath -m "$frontend_node_modules")" != "$(realpath -m "$legacy_frontend_node_modules")" ]]; then
      echo "错误：BUILD 工作区 node_modules 链接指向非预期位置。" >&2
      exit 1
    fi
    unlink "$frontend_node_modules"
  fi

  if [[ -d "$legacy_frontend_node_modules" ]]; then
    if [[ -e "$frontend_node_modules" || -L "$frontend_node_modules" ]]; then
      echo "错误：新旧 BUILD 前端依赖同时存在，拒绝自动覆盖。" >&2
      echo "  current: $frontend_node_modules" >&2
      echo "  legacy: $legacy_frontend_node_modules" >&2
      exit 1
    fi
    mv "$legacy_frontend_node_modules" "$frontend_node_modules"
  fi

  legacy_frontend_dependencies="$(dirname "$legacy_frontend_node_modules")"
  if [[ -d "$legacy_frontend_dependencies" ]] && \
     [[ -z "$(find "$legacy_frontend_dependencies" -mindepth 1 -maxdepth 1 -print -quit)" ]]; then
    rmdir "$legacy_frontend_dependencies"
  fi
}

migrate_legacy_frontend_dependencies

verify_dependencies() {
  if [[ -L "$frontend_node_modules" ]]; then
    echo "错误：BUILD 前端依赖必须是镜像工作区内的实体目录，不能是链接。" >&2
    exit 1
  fi
  if [[ ! -d "$frontend_node_modules" || ! -x "$frontend_node_modules/.bin/next" ]]; then
    echo "错误：BUILD 内缺少前端依赖；请先运行 make setup。" >&2
    exit 1
  fi
}

sync_frontend_once() {
  node "$script_dir/sync-frontend-workspace.mjs" once "$frontend_source" "$frontend_workspace"
}

prepare_workspace() {
  sync_frontend_once
  verify_dependencies
}

export_workspace_environment() {
  export CS_REPO_ROOT
  export CS_FRONTEND_SOURCE_ROOT="$frontend_source"
  export NEXT_TELEMETRY_DISABLED=1
}

run_watched_script() {
  local watched_script=$1
  shift
  local scratch_dir ready_file watcher_pid dev_pid first_pid first_status
  scratch_dir="$(mktemp -d "$CS_TMP_DIR/frontend-dev.XXXXXX")"
  ready_file="$scratch_dir/source-sync-ready"

  cleanup_dev() {
    if [[ -n "${watcher_pid:-}" ]] && kill -0 "$watcher_pid" 2>/dev/null; then
      kill "$watcher_pid" 2>/dev/null || true
      wait "$watcher_pid" 2>/dev/null || true
    fi
    if [[ -n "${dev_pid:-}" ]] && kill -0 "$dev_pid" 2>/dev/null; then
      kill "$dev_pid" 2>/dev/null || true
      wait "$dev_pid" 2>/dev/null || true
    fi
    rm -f "$ready_file"
    rmdir "$scratch_dir" 2>/dev/null || true
  }
  trap cleanup_dev EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  node "$script_dir/sync-frontend-workspace.mjs" watch \
    "$frontend_source" "$frontend_workspace" "$ready_file" &
  watcher_pid=$!

  for _ in {1..200}; do
    [[ -f "$ready_file" ]] && break
    if ! kill -0 "$watcher_pid" 2>/dev/null; then
      wait "$watcher_pid"
      return $?
    fi
    sleep 0.05
  done
  if [[ ! -f "$ready_file" ]]; then
    echo "错误：等待前端源码镜像就绪超时。" >&2
    return 1
  fi

  export_workspace_environment
  npm --prefix "$frontend_workspace" run "$watched_script" -- "$@" &
  dev_pid=$!

  set +e
  wait -n -p first_pid "$watcher_pid" "$dev_pid"
  first_status=$?
  set -e
  if [[ "$first_pid" == "$watcher_pid" ]] && kill -0 "$dev_pid" 2>/dev/null; then
    echo "错误：前端源码同步进程提前退出；正在停止 dev server。" >&2
    return 1
  fi
  return "$first_status"
}

case "$command_name" in
  setup)
    sync_frontend_once
    npm --prefix "$frontend_workspace" ci
    ;;
  prepare)
    prepare_workspace
    printf 'frontend workspace: %s\n' "$frontend_workspace"
    printf 'frontend dependencies: %s\n' "$frontend_node_modules"
    printf 'frontend dist: %s\n' "$frontend_dist"
    ;;
  dev|test:watch|test:e2e:ui)
    verify_dependencies
    run_watched_script "$command_name" "$@"
    ;;
  gen:api)
    prepare_workspace
    export_workspace_environment
    npm --prefix "$frontend_workspace" run gen:api -- "$@"
    install -m 0644 \
      "$frontend_workspace/src/lib/api-types.gen.ts" \
      "$frontend_source/src/lib/api-types.gen.ts"
    ;;
  *)
    prepare_workspace
    export_workspace_environment
    npm --prefix "$frontend_workspace" run "$command_name" -- "$@"
    ;;
esac
