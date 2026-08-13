#!/usr/bin/env bash
set -Eeuo pipefail

script_frontend_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ ! -x "$script_frontend_root/node_modules/.bin/next" ]]; then
  source_repo_root="$(realpath "$script_frontend_root/..")"
  if [[ "$script_frontend_root" == "$source_repo_root/frontend" && -x "$source_repo_root/scripts/frontend.sh" ]]; then
    exec "$source_repo_root/scripts/frontend.sh" gate "$@"
  fi
fi

API_TYPES="src/lib/api-types.gen.ts"

repo_root="${CS_REPO_ROOT:-}"
if [[ -z "$repo_root" ]]; then
  repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || {
    echo "gate: must run inside a Git worktree." >&2
    exit 1
  }
fi
repo_root="$(realpath "$repo_root")"
if ! git -C "$repo_root" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "gate: must run inside a Git worktree." >&2
  exit 1
fi

frontend_root="$script_frontend_root"
source_frontend_root="$(realpath "${CS_FRONTEND_SOURCE_ROOT:-$frontend_root}")"
repo_frontend_path="$(realpath --relative-to="$repo_root" "$source_frontend_root")"
case "$repo_frontend_path" in
  ..|../*)
    echo "gate: source frontend root must be inside the Git worktree." >&2
    exit 1
    ;;
esac
api_repo_path="$repo_frontend_path/$API_TYPES"

cd "$frontend_root"

run_step() {
  local name="$1"
  shift

  echo
  echo "==> gate: ${name}"
  "$@"
}

ensure_api_types_clean_before_codegen() {
  if [[ -n "$(git -C "$repo_root" status --porcelain -- "$api_repo_path")" ]]; then
    cat >&2 <<MSG
gate: ${API_TYPES} already has uncommitted changes.
Resolve or stash those changes before running the OpenAPI drift gate; refusing to overwrite user work.
MSG
    exit 1
  fi
}

restore_generated_api_types() {
  if ! git -C "$repo_root" diff --quiet -- "$api_repo_path"; then
    git -C "$repo_root" diff -- "$api_repo_path" | git -C "$repo_root" apply -R --whitespace=nowarn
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

  if [[ "$frontend_root" != "$source_frontend_root" ]]; then
    if cmp -s "$frontend_root/$API_TYPES" "$source_frontend_root/$API_TYPES"; then
      return 0
    fi
    diff -u "$source_frontend_root/$API_TYPES" "$frontend_root/$API_TYPES" || true
    cat >&2 <<MSG
gate: OpenAPI type drift detected.
openapi/openapi.yaml changed but generated types were not refreshed.
Run \`npm run gen:api\` in a dependency-equipped workspace and commit ${API_TYPES}.
The BUILD workspace was modified; the source worktree was left untouched.
MSG
    exit 1
  fi

  if ! git -C "$repo_root" diff --exit-code -- "$api_repo_path"; then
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

# studio-ST 冒烟门：studio 相关改动必须过真实栈症状级冒烟（e2e/studio-st @smoke）。
# - 触发条件：本次推送 diff（或工作区改动）涉及 studio 相关路径
# - fail-closed：触发后栈不可达 → 直接失败，绝不静默跳过（写了不跑=假绿）
# - 前提：按部署纪律「改完代码先部署到容器」，本门验证的是 live 栈当前状态
# - 逃生阀：CS_GATE_SKIP_ST=1 —— 与 --no-verify 同规格，必须在 commit/PR 说明理由
run_studio_st_gate() {
  local studio_paths='^(src/components/studio/|src/lib/studio/|src/lib/mermaid/|src/components/composer/|e2e/studio-st/)'
  local base changed
  base="${CS_GATE_BASE_SHA:-}"
  if [[ -n "$base" ]] && ! git -C "$repo_root" cat-file -e "${base}^{commit}" 2>/dev/null; then
    base=""
  fi
  if [[ -z "$base" ]]; then
    base="$(git -C "$repo_root" merge-base HEAD '@{upstream}' 2>/dev/null || git -C "$repo_root" merge-base HEAD origin/main 2>/dev/null || echo '')"
  fi
  changed="$(
    {
      [[ -n "$base" ]] && git -C "$repo_root" diff --name-only "$base" HEAD -- "$repo_frontend_path"
      git -C "$repo_root" status --porcelain -- "$repo_frontend_path" | cut -c4-
    } 2>/dev/null | sed "s#^${repo_frontend_path}/##"
  )"
  if ! grep -qE "$studio_paths" <<<"$changed"; then
    echo
    echo "==> gate: studio-st smoke（跳过——本次改动不涉及 studio 相关路径）"
    return 0
  fi

  if [[ "${CS_GATE_SKIP_ST:-}" == "1" ]]; then
    echo
    echo "==> gate: studio-st smoke 被 CS_GATE_SKIP_ST=1 显式跳过——必须在 commit/PR 说明理由" >&2
    return 0
  fi

  echo
  echo "==> gate: studio-st smoke（真实栈症状级冒烟，~30s）"
  local api="${ST_API_URL:-http://localhost:8080/api/v1}"
  local ui="${E2E_BASE_URL:-http://192.168.67.3:8000}"
  if ! curl -sf -o /dev/null --max-time 5 "${api%/api/v1}/ready" || ! curl -sf -o /dev/null --max-time 5 "$ui/studio"; then
    cat >&2 <<MSG
gate: studio-st smoke 被触发但真实栈不可达（backend ${api} / frontend ${ui}）。
fail-closed：起栈后重试，或 CS_GATE_SKIP_ST=1 显式跳过并在 commit/PR 说明理由。
MSG
    exit 1
  fi
  ST_API_URL="$api" E2E_BASE_URL="$ui" npx playwright test e2e/studio-st --grep @smoke --workers=2
}

run_step "lint" npm run lint
run_step "typecheck" npm run typecheck
run_openapi_drift_gate
run_step "test" npm run test
run_step "build" npm run build
run_studio_st_gate

echo
echo "gate: all checks passed."
