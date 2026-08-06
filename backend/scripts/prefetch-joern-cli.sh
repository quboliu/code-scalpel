#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
joern_version="${JOERN_VERSION:-v4.0.548}"
cache_dir="${CS_JOERN_CACHE_DIR:-${repo_root}/deployments/joern-cache}"
joern_url="${JOERN_URL:-https://github.com/joernio/joern/releases/download/${joern_version}/joern-cli.zip}"
zip_path="${cache_dir}/joern-cli-${joern_version}.zip"
part_path="${zip_path}.part"

mkdir -p "${cache_dir}"

if [[ -s "${zip_path}" ]]; then
  echo "Joern CLI already cached: ${zip_path}"
else
  echo "Downloading ${joern_url}"
  curl -fL \
    --retry 20 \
    --retry-all-errors \
    --retry-delay 5 \
    --connect-timeout 30 \
    --speed-time 60 \
    --speed-limit 10240 \
    -C - "${joern_url}" \
    -o "${part_path}"
  mv "${part_path}" "${zip_path}"
fi

unzip -tq "${zip_path}" >/dev/null
du -h "${zip_path}"
echo "Use with docker compose builds via CS_JOERN_CACHE_DIR=${cache_dir}"
