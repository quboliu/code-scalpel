#!/usr/bin/env bash
set -Eeuo pipefail

API_TYPES="src/lib/api-types.gen.ts"

repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || {
  echo "gate: must run inside a Git worktree." >&2
  exit 1
}

cd "$repo_root"

run_step() {
  local name="$1"
  shift

  echo
  echo "==> gate: ${name}"
  "$@"
}

ensure_api_types_clean_before_codegen() {
  if [[ -n "$(git status --porcelain -- "$API_TYPES")" ]]; then
    cat >&2 <<MSG
gate: ${API_TYPES} already has uncommitted changes.
Resolve or stash those changes before running the OpenAPI drift gate; refusing to overwrite user work.
MSG
    exit 1
  fi
}

restore_generated_api_types() {
  if ! git diff --quiet -- "$API_TYPES"; then
    git diff -- "$API_TYPES" | git apply -R --whitespace=nowarn
  fi
}

run_openapi_drift_gate() {
  echo
  echo "==> gate: OpenAPI type drift"

  ensure_api_types_clean_before_codegen
  if ! npm run gen:api; then
    echo "gate: npm run gen:api failed." >&2
    restore_generated_api_types
    exit 1
  fi

  if ! git diff --exit-code -- "$API_TYPES"; then
    cat >&2 <<MSG
gate: OpenAPI type drift detected.
openapi/openapi.yaml changed but generated types were not refreshed.
Run \`npm run gen:api\` and commit ${API_TYPES}.
Reverting ${API_TYPES} to keep the working tree clean after this failed gate.
MSG
    restore_generated_api_types
    exit 1
  fi
}

run_step "lint" npm run lint
run_step "typecheck" npm run typecheck
run_openapi_drift_gate
run_step "test" npm run test
run_step "build" npm run build

echo
echo "gate: all checks passed."
