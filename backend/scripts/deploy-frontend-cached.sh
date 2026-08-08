#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
MONOREPO_ROOT="$(cd "${BACKEND_ROOT}/.." && pwd)"
# shellcheck source=../../scripts/deployment-paths.sh
source "$MONOREPO_ROOT/scripts/deployment-paths.sh"
WEB_APP_DIR="$(cs_require_workspace_path CS_FRONTEND_DIR "${CS_FRONTEND_DIR:-$MONOREPO_ROOT/frontend}")"
COMPOSE_FILE="${BACKEND_ROOT}/deployments/docker-compose.yml"
CACHE_COMPOSE_FILE="${BACKEND_ROOT}/deployments/docker-compose.frontend-cache.yml"

hash_input() {
  sha256sum \
    "${WEB_APP_DIR}/package.json" \
    "${WEB_APP_DIR}/package-lock.json" \
    "${WEB_APP_DIR}/Dockerfile" \
    "${WEB_APP_DIR}/Dockerfile.cached"
}

LOCK_HASH="$(hash_input | sha256sum | awk '{print substr($1, 1, 16)}')"
DEPS_IMAGE="${FRONTEND_DEPS_IMAGE:-code-scalpel-web-deps:${LOCK_HASH}}"

if docker image inspect "${DEPS_IMAGE}" >/dev/null 2>&1; then
  echo "Using cached frontend deps image: ${DEPS_IMAGE}"
else
  echo "Building frontend deps image: ${DEPS_IMAGE}"
  docker build --progress=plain --target deps -t "${DEPS_IMAGE}" "${WEB_APP_DIR}"
fi

FRONTEND_DEPS_IMAGE="${DEPS_IMAGE}" "$MONOREPO_ROOT/scripts/compose.sh" --progress=plain \
  -f "${COMPOSE_FILE}" \
  -f "${CACHE_COMPOSE_FILE}" \
  up -d --no-deps --build frontend
