#!/usr/bin/env bash
set -Eeuo pipefail

frontend_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
script_name="${1:-}"
if [[ -z "$script_name" ]]; then
  echo "frontend npm runner: missing script name." >&2
  exit 2
fi
shift

if [[ ! -x "$frontend_root/node_modules/.bin/next" ]]; then
  source_repo_root="$(realpath "$frontend_root/..")"
  if [[ "$frontend_root" == "$source_repo_root/frontend" && -x "$source_repo_root/scripts/frontend.sh" ]]; then
    exec "$source_repo_root/scripts/frontend.sh" "$script_name" "$@"
  fi
  echo "frontend npm runner: dependencies are unavailable in this workspace." >&2
  exit 1
fi

cd "$frontend_root"

case "$script_name" in
  dev) exec next dev "$@" ;;
  build) exec next build "$@" ;;
  start) exec next start "$@" ;;
  lint) exec next lint "$@" ;;
  typecheck) exec tsc --noEmit "$@" ;;
  check)
    npm run lint
    npm run typecheck
    exec npm run test
    ;;
  gate) exec bash scripts/gate.sh "$@" ;;
  test) exec vitest run "$@" ;;
  test:e2e) exec playwright test "$@" ;;
  test:st) exec playwright test e2e/studio-st --workers=2 "$@" ;;
  test:st:smoke) exec playwright test e2e/studio-st --grep @smoke --workers=2 "$@" ;;
  test:e2e:ui) exec playwright test --ui "$@" ;;
  test:watch) exec vitest "$@" ;;
  gen:api) exec openapi-typescript openapi/openapi.yaml -o src/lib/api-types.gen.ts "$@" ;;
  *)
    echo "frontend npm runner: unsupported script '$script_name'." >&2
    exit 2
    ;;
esac
