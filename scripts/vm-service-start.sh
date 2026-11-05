#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export CS_BUILD_ROOT="${CS_BUILD_ROOT:-$HOME/BUILD}"
public_host="$(ip -4 -j route get 1.1.1.1 | python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["prefsrc"])')"
python3 "$repo_root/scripts/prepare-vm-deployment.py" \
  --public-host "$public_host" \
  --key-file "$CS_BUILD_ROOT/projs/code-scalpel/secrets/deepseek.key"
if [[ -d /workspace/management/code-scalpel ]]; then
  install -m 0600 "$CS_BUILD_ROOT/projs/code-scalpel/secrets/access.txt" \
    /workspace/management/code-scalpel/access.txt
fi
exec "$repo_root/scripts/vm-deploy.sh" up -d --no-build --pull never --wait --wait-timeout 300
