#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export CS_BUILD_ROOT="${CS_BUILD_ROOT:-$HOME/BUILD}"
# shellcheck source=deployment-paths.sh
source "$repo_root/scripts/deployment-paths.sh"
env_file="$(cs_require_build_path CS_VM_ENV_FILE "${CS_VM_ENV_FILE:-$CS_PROJECT_BUILD_ROOT/secrets/vm.env}")"
if [[ ! -s "$env_file" ]]; then
  echo "Prepare the restricted VM environment before starting the stack." >&2
  exit 1
fi
if [[ $# -eq 0 ]]; then
  set -- up -d --no-build
fi
cd "$repo_root"
exec "$repo_root/scripts/compose.sh" --parallel 1 --env-file "$env_file" \
  -f "$repo_root/backend/deployments/docker-compose.yml" \
  -f "$repo_root/frontend/docker-compose.yml" \
  -f "$repo_root/backend/deployments/reverse-proxy/dev/docker-compose.edge.yml" \
  -f "$repo_root/backend/deployments/docker-compose.vm.yml" "$@"
