#!/usr/bin/env bash
# setup-projects.sh — Batch-create test projects + upload a small ZIP to each,
# producing .env.capacity with AUTH_TOKEN and PROJECT_IDS_<LANG> lists for the
# Layer-4 capacity-discovery scenarios.
#
# Usage:
#   bash setup-projects.sh                    # uses defaults
#   PROJECTS_PER_LANG=8 bash setup-projects.sh
#
# Env:
#   API_URL              default http://localhost:8080
#   EMAIL                default capacity-test@local
#   PASSWORD             default capacity-test-pw-12345
#   DISPLAY_NAME         default Capacity Test
#   PROJECTS_PER_LANG    default 4
#   ZIP_PATH             default ${CORPUS_DIR}/urfave-cli.zip
#   CORPUS_DIR           default $(pwd)/.cache/corpus
#   OUT_ENV              default .env.capacity
#
# Output: .env.capacity (sourceable)

set -euo pipefail

API_URL="${API_URL:-http://localhost:8080}"
# Default to the built-in demo user (see deployments/docker-compose.yml server env
# DEMO_USER_ENABLED=true). Override to provision a fresh test user instead.
EMAIL="${EMAIL:-admin@codescalpel.local}"
PASSWORD="${PASSWORD:-Admin123456!}"
DISPLAY_NAME="${DISPLAY_NAME:-Platform Admin}"
PROJECTS_PER_LANG="${PROJECTS_PER_LANG:-4}"
# Space-separated language list to provision (e.g. "go" / "go java rust").
# Note: the ZIP_PATH below is single — using a Go ZIP for Java/Rust projects
# will yield analyze failures, so override LANGUAGES when corpora aren't matched.
LANGUAGES="${LANGUAGES:-go java rust}"
CORPUS_DIR="${CORPUS_DIR:-$(pwd)/.cache/corpus}"
ZIP_PATH="${ZIP_PATH:-${CORPUS_DIR}/urfave-cli.zip}"
OUT_ENV="${OUT_ENV:-.env.capacity}"

for cmd in curl jq; do
  command -v "$cmd" >/dev/null || { echo "Missing: $cmd" >&2; exit 1; }
done

if [[ ! -f "$ZIP_PATH" ]]; then
  echo "ZIP not found: $ZIP_PATH" >&2
  echo "Run 'make fetch-corpus' first (or set ZIP_PATH to an existing file)." >&2
  exit 1
fi
ZIP_SIZE=$(stat -c %s "$ZIP_PATH" 2>/dev/null || stat -f %z "$ZIP_PATH")
echo "[info] using ZIP $ZIP_PATH (${ZIP_SIZE} bytes)"

# ---------- 1. register (idempotent) ----------
echo "[1/4] register $EMAIL (may already exist)"
REG_HTTP=$(curl -sS -o /tmp/cap-reg.json -w '%{http_code}' \
  -X POST "$API_URL/api/v1/auth/register" \
  -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg e "$EMAIL" --arg p "$PASSWORD" --arg d "$DISPLAY_NAME" \
    '{email:$e, password:$p, display_name:$d}')") || true
echo "       register HTTP $REG_HTTP"

# ---------- 2. login ----------
echo "[2/4] login"
LOGIN_HTTP=$(curl -sS -o /tmp/cap-login.json -w '%{http_code}' \
  -X POST "$API_URL/api/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg e "$EMAIL" --arg p "$PASSWORD" '{email:$e, password:$p}')")
if [[ "$LOGIN_HTTP" != "200" ]]; then
  echo "Login failed: HTTP $LOGIN_HTTP" >&2
  cat /tmp/cap-login.json >&2
  exit 1
fi
AUTH_TOKEN=$(jq -r '.token' /tmp/cap-login.json)
[[ -n "$AUTH_TOKEN" && "$AUTH_TOKEN" != "null" ]] || { echo "no token" >&2; exit 1; }
echo "       got token (${#AUTH_TOKEN} chars)"

H_JSON=(-H "Authorization: Bearer $AUTH_TOKEN" -H 'Content-Type: application/json')

create_one_project() {
  local lang="$1"
  local index="$2"
  local name="cap-${lang}-${index}-$(date +%s%N | tail -c 6)"

  # Step 1: create project
  local body
  body=$(jq -nc --arg n "$name" --arg lang "$lang" \
    '{name:$n, description:"capacity-test", visibility:"private", source_type:"zip_upload", language:$lang}')
  local resp
  resp=$(curl -sS -X POST "$API_URL/api/v1/projects" "${H_JSON[@]}" -d "$body")
  local pid
  pid=$(echo "$resp" | jq -r '.id // empty')
  if [[ -z "$pid" ]]; then
    echo "[err] create_project $lang/$index: $resp" >&2
    return 1
  fi

  # Step 2: get presigned upload URL
  local urlResp
  urlResp=$(curl -sS -X POST "$API_URL/api/v1/projects/$pid/upload-url" \
    -H "Authorization: Bearer $AUTH_TOKEN")
  local upUrl objKey
  upUrl=$(echo "$urlResp" | jq -r '.upload_url // .upload_url_signed // empty')
  objKey=$(echo "$urlResp" | jq -r '.object_key // empty')
  if [[ -z "$upUrl" || -z "$objKey" ]]; then
    echo "[err] upload-url $pid: $urlResp" >&2
    return 1
  fi

  # Step 3: real PUT to MinIO (presigned URL embeds auth)
  local putHttp
  putHttp=$(curl -sS -o /dev/null -w '%{http_code}' -X PUT --upload-file "$ZIP_PATH" "$upUrl")
  if [[ "$putHttp" != "200" && "$putHttp" != "204" ]]; then
    # try once more
    sleep 1
    putHttp=$(curl -sS -o /dev/null -w '%{http_code}' -X PUT --upload-file "$ZIP_PATH" "$upUrl")
    if [[ "$putHttp" != "200" && "$putHttp" != "204" ]]; then
      echo "[err] PUT to MinIO failed for $pid (HTTP $putHttp)" >&2
      return 1
    fi
  fi

  # Step 4: confirm upload
  local conf
  conf=$(curl -sS -X POST "$API_URL/api/v1/projects/$pid/upload-complete" \
    "${H_JSON[@]}" -d "$(jq -nc --arg k "$objKey" '{object_key:$k}')")
  if ! echo "$conf" | jq -e '.success == true' >/dev/null 2>&1; then
    echo "[err] upload-complete $pid: $conf" >&2
    return 1
  fi

  echo "$pid"
}

echo "[3/4] creating $PROJECTS_PER_LANG projects × {$LANGUAGES}"
declare -a IDS_GO=() IDS_JAVA=() IDS_RUST=()
for lang in $LANGUAGES; do
  for i in $(seq 1 "$PROJECTS_PER_LANG"); do
    pid=$(create_one_project "$lang" "$i") || {
      echo "ABORTING after $lang/$i failure" >&2
      exit 1
    }
    case "$lang" in
      go) IDS_GO+=("$pid");;
      java) IDS_JAVA+=("$pid");;
      rust) IDS_RUST+=("$pid");;
    esac
    printf '       [+] %s #%d → %s\n' "$lang" "$i" "$pid"
  done
done

# ---------- 4. emit .env.capacity ----------
echo "[4/4] writing $OUT_ENV"
join_csv() {
  local IFS=,
  echo "${*:-}"
}
GO_CSV=$(join_csv "${IDS_GO[@]:-}")
JAVA_CSV=$(join_csv "${IDS_JAVA[@]:-}")
RUST_CSV=$(join_csv "${IDS_RUST[@]:-}")
# Join only non-empty parts to avoid leading/trailing commas
ALL_CSV=$(printf '%s\n' "$GO_CSV" "$JAVA_CSV" "$RUST_CSV" | grep -v '^$' | paste -sd, -)

cat > "$OUT_ENV" <<EOF
# generated by setup-projects.sh on $(date -Iseconds)
export API_URL=$API_URL
export AUTH_TOKEN=$AUTH_TOKEN
export PROJECT_IDS_GO=$GO_CSV
export PROJECT_IDS_JAVA=$JAVA_CSV
export PROJECT_IDS_RUST=$RUST_CSV
export PROJECT_IDS=$ALL_CSV
EOF

echo "Done. source $OUT_ENV before running k6 scenarios."
echo "Totals: go=${#IDS_GO[@]} java=${#IDS_JAVA[@]} rust=${#IDS_RUST[@]}"
