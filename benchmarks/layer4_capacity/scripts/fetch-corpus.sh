#!/usr/bin/env bash
# Fetch real OSS repos described in config/corpus.json and bundle each as a ZIP
# under ${CORPUS_DIR}. Idempotent: skips entries whose ZIP already exists.
#
# Usage:
#   bash fetch-corpus.sh                  # fetch all entries
#   bash fetch-corpus.sh --only urfave-cli
#
# Env:
#   CORPUS_DIR  default: ./.cache/corpus
#   CONFIG      default: $(dirname $0)/../config/corpus.json

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG="${CONFIG:-${SCRIPT_DIR}/../config/corpus.json}"
CORPUS_DIR="${CORPUS_DIR:-$(pwd)/.cache/corpus}"
ONLY=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --only) ONLY="$2"; shift 2;;
    -h|--help)
      grep '^#' "$0" | sed 's/^# \{0,1\}//'
      exit 0;;
    *) echo "Unknown arg: $1" >&2; exit 2;;
  esac
done

if [[ ! -f "$CONFIG" ]]; then
  echo "Config not found: $CONFIG" >&2
  exit 1
fi

for cmd in git zip jq; do
  command -v "$cmd" >/dev/null || { echo "Missing required command: $cmd" >&2; exit 1; }
done

mkdir -p "$CORPUS_DIR"
echo "Corpus cache: $CORPUS_DIR"

# jq emits one TSV row per repo: name\trepo\tref
mapfile -t ENTRIES < <(jq -r '.corpus[] | [.name, .repo, .ref] | @tsv' "$CONFIG")

for row in "${ENTRIES[@]}"; do
  IFS=$'\t' read -r name repo ref <<<"$row"
  if [[ -n "$ONLY" && "$ONLY" != "$name" ]]; then
    continue
  fi

  zip_path="${CORPUS_DIR}/${name}.zip"
  clone_path="${CORPUS_DIR}/${name}"

  if [[ -f "$zip_path" ]]; then
    echo "[skip] $name → $zip_path already exists"
    continue
  fi

  echo "[clone] $name @ $ref ← $repo"
  rm -rf "$clone_path"
  git clone --depth 1 --branch "$ref" "$repo" "$clone_path"

  echo "[zip]   $name → $zip_path"
  (cd "$CORPUS_DIR" && zip -qr "${name}.zip" "$name")

  # keep the clone dir on first run to allow inspection; remove if KEEP_CLONE=0
  if [[ "${KEEP_CLONE:-1}" == "0" ]]; then
    rm -rf "$clone_path"
  fi
done

echo "Done. Listing:"
ls -lh "$CORPUS_DIR"/*.zip 2>/dev/null || true
