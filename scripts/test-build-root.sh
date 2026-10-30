#!/usr/bin/env bash
set -euo pipefail
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(realpath "$script_dir/..")"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT
probe() {
  env -u CS_BUILD_ROOT -u CS_PROJECT_BUILD_ROOT -u CS_TMP_DIR -u CS_WORKSPACE_ROOT \
    -u CS_DATA_DIR -u CS_SEED_ASSETS_HOST_DIR -u CS_API_KEY_FILE \
    "$@" bash -c 'source "$1" || exit; printf "%s\n" "$CS_BUILD_ROOT" "$CS_PROJECT_BUILD_ROOT"' _ "$script_dir/deployment-paths.sh"
}
expect_fail() {
  if probe "$@" >"$scratch/error" 2>&1; then
    echo "不安全路径被接受：$*" >&2
    exit 1
  fi
}
# 仓库直接放在 HOME 下也能使用默认状态目录；不把整个 HOME 误判为源码。
mkdir -p "$scratch/home-layout/repo/scripts"
cp "$script_dir/deployment-paths.sh" "$scratch/home-layout/repo/scripts/"
actual="$(env -u CS_BUILD_ROOT -u CS_PROJECT_BUILD_ROOT -u CS_TMP_DIR -u CS_WORKSPACE_ROOT HOME="$scratch/home-layout" XDG_STATE_HOME= bash -c 'source "$1" || exit; printf "%s" "$CS_BUILD_ROOT"' _ "$scratch/home-layout/repo/scripts/deployment-paths.sh")"
[[ "$actual" == "$scratch/home-layout/.local/state/code-scalpel-build" ]]
expected="$scratch/state/code-scalpel-build"
actual="$(probe XDG_STATE_HOME="$scratch/state")"
[[ "$actual" == "$expected"$'\n'"$expected/projs/code-scalpel" ]]
actual="$(probe HOME="$scratch/home" XDG_STATE_HOME=)"
[[ "$actual" == "$scratch/home/.local/state/code-scalpel-build"$'\n'"$scratch/home/.local/state/code-scalpel-build/projs/code-scalpel" ]]
actual="$(probe CS_BUILD_ROOT="$scratch/custom build" CS_PROJECT_BUILD_ROOT="$scratch/custom build/project")"
[[ "$actual" == "$scratch/custom build"$'\n'"$scratch/custom build/project" ]]
expect_fail CS_BUILD_ROOT=relative
expect_fail CS_BUILD_ROOT=/
expect_fail CS_BUILD_ROOT="$repo_root/build"
expect_fail CS_BUILD_ROOT="$(dirname "$repo_root")"
expect_fail CS_BUILD_ROOT="$scratch/build" CS_PROJECT_BUILD_ROOT="$scratch/outside"
expect_fail CS_BUILD_ROOT="$scratch/build" CS_PROJECT_BUILD_ROOT=relative
mkdir -p "$scratch/build"
ln -s "$repo_root" "$scratch/source-link"
expect_fail CS_BUILD_ROOT="$scratch/source-link/build"
ln -s "$scratch/outside" "$scratch/build/escape"
expect_fail CS_BUILD_ROOT="$scratch/build" CS_PROJECT_BUILD_ROOT="$scratch/build/escape"
expect_fail CS_BUILD_ROOT="$scratch/build" CS_TMP_DIR="$scratch/outside"
# 后端默认输出也必须遵循配置，并保留带空格路径的引用。
actual="$(env -u CS_PROJECT_BUILD_ROOT -u CS_TMP_DIR CS_BUILD_ROOT="$scratch/custom build" make -sn -C "$repo_root/backend" build-server)"
[[ "$actual" == *'"'"$scratch/custom build/projs/code-scalpel/bin/server"'"'* ]]
echo "BUILD 默认、自定义、空格、重叠与软链接边界测试通过。"
