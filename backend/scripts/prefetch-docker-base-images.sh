#!/usr/bin/env bash
set -euo pipefail

# Preload Docker base images used by Code Scalpel builds. By default this only
# pulls images that are missing locally; set CS_PREFETCH_REFRESH=1 to force a
# registry refresh.

images=(
  "gcr.io/distroless/static-debian12:nonroot"
  "golang:1.25.11-alpine"
  "golang:1.25.11-bookworm"
  "node:22-bookworm-slim"
  "node:22-alpine"
  "maven:3.9-eclipse-temurin-21"
  "eclipse-temurin:21-jdk"
  "eclipse-temurin:21-jre"
)

refresh="${CS_PREFETCH_REFRESH:-0}"

for image in "${images[@]}"; do
  if [[ "${refresh}" != "1" ]] && docker image inspect "${image}" >/dev/null 2>&1; then
    echo "[base-cache] present: ${image}"
    continue
  fi
  echo "[base-cache] pulling: ${image}"
  docker pull "${image}"
done

echo "[base-cache] done"
