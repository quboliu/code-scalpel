#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PATTERN='workbench|Workbench|/workbench|workbench_doc|workbench-doc|CodeScalpelWorkbench'
ALLOWLIST="scripts/workbench-naming-allowlist.txt"

SCAN_PATHS=(
  "CONTEXT.md"
  "README.md"
  "api"
  "cmd"
  "internal"
  "pkg"
  "scripts"
  "docs"
  ".github"
)

EXCLUDE_PATHS=(
  ":!docs/workbench-to-studio-migration.md"
  ":!scripts/check-workbench-naming.sh"
  ":!scripts/workbench-naming-allowlist.txt"
)

if [[ ! -f "$ALLOWLIST" ]]; then
  echo "missing allowlist: $ALLOWLIST" >&2
  exit 2
fi

declare -A allowed_counts
declare -A allowed_categories

while IFS=$'\t' read -r path count category _note; do
  [[ -z "${path:-}" || "${path:0:1}" == "#" ]] && continue
  if [[ ! "$count" =~ ^[0-9]+$ ]]; then
    echo "invalid allowlist count for $path: $count" >&2
    exit 2
  fi
  allowed_counts["$path"]="$count"
  allowed_categories["$path"]="${category:-uncategorized}"
done < "$ALLOWLIST"

actual="$(
  {
    git grep -c -I -E "$PATTERN" -- "${SCAN_PATHS[@]}" "${EXCLUDE_PATHS[@]}" 2>/dev/null || true
    if [[ "$#" -gt 0 ]]; then
      for extra_path in "$@"; do
        if [[ -f "$extra_path" ]]; then
          count="$(rg -c -I -e "$PATTERN" "$extra_path" 2>/dev/null || true)"
          if [[ -n "$count" && "$count" != "0" ]]; then
            echo "$extra_path:$count"
          fi
        else
          rg -c -I -e "$PATTERN" "$extra_path" 2>/dev/null || true
        fi
      done
    fi
  } | sort
)"

violations=0

while IFS=: read -r path count; do
  [[ -z "${path:-}" ]] && continue
  if [[ ! "$count" =~ ^[0-9]+$ ]]; then
    echo "invalid scan count for $path: $count" >&2
    violations=$((violations + 1))
    continue
  fi
  allowed="${allowed_counts[$path]:-}"
  if [[ -z "$allowed" ]]; then
    echo "unexpected Workbench naming hit: $path has $count matching line(s), no allowlist entry" >&2
    violations=$((violations + 1))
    continue
  fi
  if (( count > allowed )); then
    category="${allowed_categories[$path]:-uncategorized}"
    echo "Workbench naming count increased: $path has $count matching line(s), allowed $allowed ($category)" >&2
    violations=$((violations + 1))
  fi
done <<< "$actual"

if (( violations > 0 )); then
  cat >&2 <<'MSG'

Workbench naming freeze failed.

Rules:
- New formal product/domain names must use Studio / Space / Document / Diagram / Settings.
- If this is a legitimate legacy alias, update docs/workbench-to-studio-migration.md first.
- Then update scripts/workbench-naming-allowlist.txt with the smallest justified count.
MSG
  exit 1
fi

echo "Workbench naming freeze passed."
