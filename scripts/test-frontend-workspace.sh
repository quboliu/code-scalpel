#!/usr/bin/env bash
set -Eeuo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/deployment-paths.sh
source "$script_dir/deployment-paths.sh"

mkdir -p "$CS_TMP_DIR"
test_root="$(mktemp -d "$CS_TMP_DIR/frontend-workspace-test.XXXXXX")"
source_root="$test_root/source"
workspace_root="$test_root/workspace"
ready_file="$test_root/ready"
watcher_pid=""

cleanup() {
  if [[ -n "$watcher_pid" ]] && kill -0 "$watcher_pid" 2>/dev/null; then
    kill "$watcher_pid" 2>/dev/null || true
    wait "$watcher_pid" 2>/dev/null || true
  fi
  rm -rf -- "$test_root"
}
trap cleanup EXIT

fail() {
  echo "frontend workspace test: $*" >&2
  exit 1
}

mkdir -p "$source_root/.next" "$source_root/node_modules" "$workspace_root/.next" "$workspace_root/node_modules"
printf 'source-v1\n' >"$source_root/source.txt"
printf 'secret\n' >"$source_root/.env.local"
printf 'generated\n' >"$source_root/.next/generated.txt"
printf 'source dependency\n' >"$source_root/node_modules/source-only.txt"
printf 'stale\n' >"$workspace_root/stale.txt"
printf 'managed dependency\n' >"$workspace_root/node_modules/managed.txt"
printf 'managed build\n' >"$workspace_root/.next/managed.txt"

node "$script_dir/sync-frontend-workspace.mjs" once "$source_root" "$workspace_root"

[[ "$(<"$workspace_root/source.txt")" == "source-v1" ]] || fail "source file was not mirrored"
[[ ! -e "$workspace_root/stale.txt" ]] || fail "stale file was not deleted"
[[ ! -e "$workspace_root/.env.local" ]] || fail "local environment file escaped into BUILD mirror"
[[ "$(<"$workspace_root/node_modules/managed.txt")" == "managed dependency" ]] || fail "managed dependency tree was not preserved"
[[ "$(<"$workspace_root/.next/managed.txt")" == "managed build" ]] || fail "managed build tree was not preserved"

node "$script_dir/sync-frontend-workspace.mjs" watch "$source_root" "$workspace_root" "$ready_file" &
watcher_pid=$!
for _ in {1..100}; do
  [[ -f "$ready_file" ]] && break
  kill -0 "$watcher_pid" 2>/dev/null || fail "watcher exited before readiness"
  sleep 0.05
done
[[ -f "$ready_file" ]] || fail "watcher readiness timed out"

printf 'source-v2\n' >"$source_root/source.txt"
for _ in {1..100}; do
  [[ -f "$workspace_root/source.txt" ]] && [[ "$(<"$workspace_root/source.txt")" == "source-v2" ]] && break
  kill -0 "$watcher_pid" 2>/dev/null || fail "watcher exited before synchronising a change"
  sleep 0.05
done
[[ "$(<"$workspace_root/source.txt")" == "source-v2" ]] || fail "watcher did not synchronise a source change"
[[ "$(<"$workspace_root/node_modules/managed.txt")" == "managed dependency" ]] || fail "watch sync modified the managed dependency tree"
[[ "$(<"$workspace_root/.next/managed.txt")" == "managed build" ]] || fail "watch sync modified the managed build tree"

runner_root="$test_root/frontend"
mkdir -p "$runner_root/scripts" "$runner_root/node_modules/.bin" "$test_root/scripts"
install -m 0755 "$CS_REPO_ROOT/frontend/scripts/run-in-build-workspace.sh" "$runner_root/scripts/run-in-build-workspace.sh"

cat >"$runner_root/node_modules/.bin/tsc" <<'SCRIPT'
#!/usr/bin/env bash
printf '%s\n' "$*" >"$CS_FRONTEND_RUNNER_RESULT"
SCRIPT
chmod +x "$runner_root/node_modules/.bin/tsc"
ln -s tsc "$runner_root/node_modules/.bin/next"
CS_FRONTEND_RUNNER_RESULT="$test_root/runner-direct.result" \
  PATH="$runner_root/node_modules/.bin:$PATH" \
  bash "$runner_root/scripts/run-in-build-workspace.sh" typecheck --pretty false
[[ "$(<"$test_root/runner-direct.result")" == "--noEmit --pretty false" ]] || fail "runner did not execute the local tool directly"

cat >"$test_root/scripts/frontend.sh" <<'SCRIPT'
#!/usr/bin/env bash
printf '%s\n' "$*" >"$CS_FRONTEND_RUNNER_RESULT"
SCRIPT
chmod +x "$test_root/scripts/frontend.sh"
rm -rf -- "$runner_root/node_modules"
CS_FRONTEND_RUNNER_RESULT="$test_root/runner-delegated.result" \
  bash "$runner_root/scripts/run-in-build-workspace.sh" test --reporter=dot
[[ "$(<"$test_root/runner-delegated.result")" == "test --reporter=dot" ]] || fail "runner did not delegate to the repository BUILD wrapper"

echo "frontend workspace test: passed"
