#!/usr/bin/env bash
set -euo pipefail

API_BASE=${DOC_CREATION_API_BASE:-http://localhost:8080/api/v1}
FRONTEND_BASE=${DOC_CREATION_FRONTEND_BASE:-http://localhost:3000}
EMAIL=${DOC_CREATION_EMAIL:-admin@codescalpel.local}
PASSWORD=${DOC_CREATION_PASSWORD:-Admin123456!}
TOKEN=${DOC_CREATION_TOKEN:-}
SKIP_AUTH=${DOC_CREATION_SKIP_AUTH:-0}

PASS=0
FAIL=0
TOTAL=0

log() {
  echo "[$1] $2"
}

record() {
  local status=$1
  local case_name=$2
  local detail=${3:-}
  TOTAL=$((TOTAL + 1))
  if [ "$status" -eq 0 ]; then
    PASS=$((PASS + 1))
    log PASS "${case_name}: ${detail}"
  else
    FAIL=$((FAIL + 1))
    log FAIL "${case_name}: ${detail}"
  fi
}

api_request() {
  local method=$1
  local path=$2
  local body=${3-}
  local tmp_body
  local status

  tmp_body=$(mktemp)

  local -a args=( -sS -X "$method" "$API_BASE$path" -o "$tmp_body" -w '%{http_code}' )
  if [ "$SKIP_AUTH" != "1" ] && [ -n "$TOKEN" ]; then
    args+=( -H "Authorization: Bearer $TOKEN" )
  fi
  if [ -n "$body" ]; then
    args+=( -H 'Content-Type: application/json' -d "$body" )
  fi

  set +e
  status=$(curl "${args[@]}")
  local rc=$?
  set -e

  if [ "$rc" -ne 0 ]; then
    rm -f "$tmp_body"
    echo "000"
    return 1
  fi

  local body_preview
  body_preview=$(head -c 200 "$tmp_body")
  echo "$path|${status}|${body_preview}" >> .tmp/doccreation-smoke-last.log
  mv "$tmp_body" "/tmp/doccreation-smoke-last.json"
  echo "$status"
  return 0
}

json_get() {
  local file=$1
  local path=$2
  python3 - "$file" "$path" <<'PY'
import json
import sys

path = sys.argv[2]
try:
    with open(sys.argv[1], 'r', encoding='utf-8') as f:
        payload = json.load(f)
except Exception:
    sys.exit(1)

if not path:
    print(json.dumps(payload))
    sys.exit(0)

segments = [segment for segment in path.split('.') if segment]
current = payload
for segment in segments:
    if isinstance(current, list):
        index = int(segment)
        if index < 0 or index >= len(current):
            sys.exit(1)
        current = current[index]
    elif isinstance(current, dict):
        if segment not in current:
            sys.exit(1)
        current = current[segment]
    else:
        sys.exit(1)

if isinstance(current, (dict, list)):
    print(json.dumps(current))
else:
    if current is None:
        print('')
    else:
        print(current)
PY
}

json_string_array() {
  local file=$1
  local path=$2
  python3 - "$file" "$path" <<'PY'
import json
import sys

try:
    with open(sys.argv[1], 'r', encoding='utf-8') as f:
        payload = json.load(f)
except Exception:
    sys.exit(1)

segments = [segment for segment in sys.argv[2].split('.') if segment]
current = payload
for segment in segments:
    if isinstance(current, list):
        index = int(segment)
        if index < 0 or index >= len(current):
            sys.exit(1)
        current = current[index]
    elif isinstance(current, dict):
        if segment not in current:
            sys.exit(1)
        current = current[segment]
    else:
        sys.exit(1)

if not isinstance(current, list):
    sys.exit(1)

for item in current:
    if item:
        print(item)
PY
}

json_array_ids() {
  local file=$1
  local array_path=$2
  local key=$3
  python3 - "$file" "$array_path" "$key" <<'PY'
import json
import sys

file_path = sys.argv[1]
array_path = sys.argv[2]
key = sys.argv[3] if len(sys.argv) > 3 else ''

try:
    with open(file_path, 'r', encoding='utf-8') as f:
        payload = json.load(f)
except Exception:
    sys.exit(1)

segments = [segment for segment in array_path.split('.') if segment]
current = payload
for segment in segments:
    if isinstance(current, list):
        index = int(segment)
        if index < 0 or index >= len(current):
            sys.exit(1)
        current = current[index]
    elif isinstance(current, dict):
        if segment not in current:
            sys.exit(1)
        current = current[segment]
    else:
        sys.exit(1)

if not isinstance(current, list):
    sys.exit(1)

for item in current:
    if not isinstance(item, dict):
        continue
    if not key:
        print(item)
        continue
    value = item.get(key)
    if value:
        print(value)
PY
}

json_collection_id_by_slug() {
  local file=$1
  local slug=$2
  python3 - "$file" "$slug" <<'PY'
import json
import sys

try:
    with open(sys.argv[1], 'r', encoding='utf-8') as f:
        payload = json.load(f)
except Exception:
    sys.exit(1)

slug = sys.argv[2]
for item in payload.get('collections', []):
    if isinstance(item, dict) and item.get('slug') == slug:
        print(item.get('id', ''))
        sys.exit(0)
sys.exit(1)
PY
}

status_in() {
  local status=$1
  local expect_csv=$2

  IFS=',' read -r -a expected <<< "$expect_csv"
  for e in "${expected[@]}"; do
    if [ "$status" = "$e" ]; then
      return 0
    fi
  done
  return 1
}

assert_status() {
  local method=$1
  local path=$2
  local body=${3-}
  local expect_csv=${4:-200}
  local label=$5
  local out

  if [ -n "$body" ]; then
    out=$(api_request "$method" "$path" "$body")
  else
    out=$(api_request "$method" "$path")
  fi

  if status_in "$out" "$expect_csv"; then
    record 0 "$label" "HTTP $out"
  else
    local fail_body=''
    if [ -f /tmp/doccreation-smoke-last.json ]; then
      fail_body=$(python3 - <<'PY'
import json

try:
    with open('/tmp/doccreation-smoke-last.json', 'r', encoding='utf-8') as f:
        payload = json.load(f)
except Exception:
    payload = {}

print(json.dumps(payload)[:200])
PY
)
    fi
    record 1 "$label" "HTTP $out body=$fail_body"
    return 1
  fi
}

assert_frontend_status() {
  local path=$1
  local expect_csv=${2:-200}
  local label=$3
  local out

  out=$(curl -sS -X GET "$FRONTEND_BASE$path" -o /tmp/doccreation-smoke-last.frontend.html -w '%{http_code}')
  if status_in "$out" "$expect_csv"; then
    record 0 "$label" "HTTP $out"
  else
    record 1 "$label" "HTTP $out body=$(head -c 180 /tmp/doccreation-smoke-last.frontend.html 2>/dev/null || true)"
  fi
}

login() {
  if [ "$SKIP_AUTH" = "1" ]; then
    return 0
  fi
  if [ -n "$TOKEN" ]; then
    return 0
  fi

  local payload
  payload=$(cat <<PY
{"email":"$EMAIL","password":"$PASSWORD"}
PY
)
  local tmp_body
  tmp_body=$(mktemp)
  local tmp_headers
  tmp_headers=$(mktemp)

  local status
  status=$(curl -sS -X POST "$API_BASE/auth/login" -H 'Content-Type: application/json' -d "$payload" -D "$tmp_headers" -o "$tmp_body" -w '%{http_code}')

  if [ "$status" != "200" ]; then
    local err=$(cat "$tmp_body")
    rm -f "$tmp_body" "$tmp_headers"
    log FAIL "login: HTTP $status, body=$err"
    return 1
  fi

  local token_value
  token_value=$(python3 - "$tmp_body" <<'PY'
import json,sys
with open(sys.argv[1], 'r', encoding='utf-8') as f:
    data=json.load(f)
print(data.get('token',''))
PY
)
  rm -f "$tmp_body" "$tmp_headers"

  if [ -z "$token_value" ]; then
    log FAIL 'login: response missing token'
    return 1
  fi

  TOKEN=$token_value
  log PASS 'login: token acquired'
  return 0
}

assert_eq() {
  local actual=$1
  local expected=$2
  local label=$3
  if [ "$actual" = "$expected" ]; then
    record 0 "$label" "expected=$expected actual=$actual"
    return 0
  fi
  record 1 "$label" "expected=$expected actual=$actual"
  return 1
}

assert_ne() {
  local actual=$1
  local expected=$2
  local label=$3
  if [ "$actual" != "$expected" ]; then
    record 0 "$label" "expected!= actual=$actual"
    return 0
  fi
  record 1 "$label" "actual=$actual, should not equal $expected"
  return 1
}

mkdir -p .tmp
log INFO "Smoke base: $API_BASE"
if [ "$SKIP_AUTH" != "1" ]; then
  if ! login; then
    echo "smoke aborted: unable to login"
    exit 2
  fi
fi

assert_status GET '/doc-creation/drafts' '' '200' 'list_drafts_primary'
assert_status GET '/doc-creation/documents' '' '200' 'list_documents_compat'

collections_status=$(api_request GET '/document-collections')
if [ "$collections_status" = "200" ]; then
  creation_drafts_collection_id=$(json_collection_id_by_slug /tmp/doccreation-smoke-last.json 'creation-drafts' || true)
  if [ -n "$creation_drafts_collection_id" ]; then
    protected_delete_status=$(api_request DELETE "/document-collections/$creation_drafts_collection_id")
    record "$([ "$protected_delete_status" = "409" ]; echo $?)" 'protect_creation_drafts_collection' "HTTP $protected_delete_status"
  else
    record 1 'protect_creation_drafts_collection' 'creation-drafts collection not found'
  fi
else
  record 1 'protect_creation_drafts_collection' "list collections HTTP $collections_status"
fi

draft_create_status=$(api_request POST '/doc-creation/drafts' '{"title":"smoke-draft"}')
record "$([ "$draft_create_status" = "201" ]; echo $?)" 'create_draft' "HTTP $draft_create_status"
if [ "$draft_create_status" = "201" ]; then
  draft_id=$(json_get /tmp/doccreation-smoke-last.json 'document.id')
else
  draft_id=''
fi

manual_create_status=$(api_request POST '/doc-creation/drafts' '{"title":"manual-first-smoke","markdown":"Manual First smoke body"}')
record "$([ "$manual_create_status" = "201" ]; echo $?)" 'create_manual_first_draft' "HTTP $manual_create_status"
if [ "$manual_create_status" = "201" ]; then
  manual_draft_id=$(json_get /tmp/doccreation-smoke-last.json 'document.id')
  manual_get_status=$(api_request GET "/doc-creation/drafts/$manual_draft_id")
  record "$([ "$manual_get_status" = "200" ]; echo $?)" 'get_manual_first_draft' "HTTP $manual_get_status"
  if [ "$manual_get_status" = "200" ]; then
    manual_markdown=$(json_get /tmp/doccreation-smoke-last.json 'document.markdown')
    assert_eq "$manual_markdown" 'Manual First smoke body' 'manual_first_markdown_preserved'
  fi
fi

assert_status POST '/doc-creation/documents' '{"title":"smoke-draft-compat"}' '201' 'create_draft_compat'
assert_status GET '/doc-creation/drafts' '' '200' 'list_drafts_after_create'

if [ -n "$draft_id" ]; then
  plan_create_status=$(api_request POST '/doc-creation/plans' "{\"goal\":\"Smoke\u5b8c\u6574\u6784\u5efa\",\"target_document_id\":\"$draft_id\",\"output_language\":\"zh\",\"apply_mode\":\"auto\",\"operation_intent\":\"create\",\"plan_json\":{\"ui_mode\":\"live\",\"trace_level\":\"visible\",\"smoke\":true}}")
  record "$([ "$plan_create_status" = "201" ]; echo $?)" 'create_auto_plan' "HTTP $plan_create_status"

  if [ "$plan_create_status" = "201" ]; then
    plan_id=$(json_get /tmp/doccreation-smoke-last.json 'id')
    plan_apply_mode=$(json_get /tmp/doccreation-smoke-last.json 'apply_mode')
    assert_eq "$plan_apply_mode" 'auto' 'plan_auto_field'
  fi

  if [ -n "${plan_id:-}" ]; then
    updated_status=$(api_request PATCH "/doc-creation/plans/$plan_id" "{\"plan_json\":{\"ui_mode\":\"live\",\"trace_level\":\"visible\",\"smoke\":\"updated\",\"notes\":\"e2e\"}}")
    record "$([ "$updated_status" = "200" ]; echo $?)" 'save_plan_json' "HTTP $updated_status"
    get_plan_status=$(api_request GET "/doc-creation/plans/$plan_id")
    record "$([ "$get_plan_status" = "200" ]; echo $?)" 'get_plan_after_save' "HTTP $get_plan_status"
  fi

  if [ -n "${plan_id:-}" ]; then
    generate_status=$(api_request POST "/doc-creation/plans/$plan_id/generate")
    if [ "$generate_status" = "201" ]; then
      proposal_status=$(json_get /tmp/doccreation-smoke-last.json 'proposal.status')
      assert_eq "$proposal_status" 'applied' 'auto_generate_applies_immediately'
      record 0 'generate_plan_auto' 'HTTP 201'
    else
      record 1 'generate_plan_auto' "HTTP $generate_status"
    fi
  fi

  # Create at least two revision history points for recover/fork check
  assert_status PATCH "/doc-creation/drafts/$draft_id" '{"markdown":"Smoke draft version one"}' '200' 'manual_revision_v1'
  assert_status PATCH "/doc-creation/drafts/$draft_id" '{"markdown":"Smoke draft version two"}' '200' 'manual_revision_v2'

  revisions_status=$(api_request GET "/doc-creation/drafts/$draft_id/revisions")
  if [ "$revisions_status" = "200" ]; then
    revision_ids=$(json_array_ids /tmp/doccreation-smoke-last.json 'revisions' 'id')
    if [ -n "$revision_ids" ]; then
      revision_count=$(printf '%s\n' "$revision_ids" | wc -l | tr -d ' ')
      if [ "$revision_count" -ge 2 ]; then
        latest_revision=$(printf '%s\n' "$revision_ids" | sed -n '1p')
        first_revision=$(printf '%s\n' "$revision_ids" | sed -n '2p')
        record 0 'list_revisions_for_recover_fork' "count=$revision_count"
      else
        record 1 'list_revisions_for_recover_fork' "count=$revision_count"
      fi
    else
      record 1 'list_revisions_for_recover_fork' 'empty revision list'
    fi
  else
    revision_ids=''
    record 1 'list_revisions_for_recover_fork' "HTTP $revisions_status"
  fi

  if [ -n "${first_revision:-}" ]; then
    recover_status=$(api_request POST "/doc-creation/drafts/$draft_id/recover" "{\"revision_id\":\"$first_revision\"}")
    record "$([ "$recover_status" = "200" ]; echo $?)" 'recover_revision' "HTTP $recover_status"

    if [ "$recover_status" = "200" ]; then
      recovered_id=$(json_get /tmp/doccreation-smoke-last.json 'document.id')
      assert_eq "$recovered_id" "$draft_id" 'recover_stays_same_document'
    fi

    fork_status=$(api_request POST "/doc-creation/drafts/$draft_id/fork" "{\"revision_id\":\"$first_revision\",\"title\":\"smoke-recover-fork\"}")
    record "$([ "$fork_status" = "200" ]; echo $?)" 'fork_from_revision' "HTTP $fork_status"
    if [ "$fork_status" = "200" ]; then
      forked_id=$(json_get /tmp/doccreation-smoke-last.json 'document.id')
      assert_ne "$forked_id" "$draft_id" 'fork_new_document'
      fork_title=$(json_get /tmp/doccreation-smoke-last.json 'document.title')
      record "$([ "$fork_title" = "smoke-recover-fork" ] && echo 0 || echo 1)" 'fork_title_applied'
    fi
  fi
else
  record 1 'create_plan' 'missing draft id from create response'
fi

assert_frontend_status '/workbench/doc' '200' 'frontend_page'

log INFO "result: pass=$PASS fail=$FAIL total=$TOTAL"
if [ "$FAIL" -ne 0 ]; then
  exit 1
fi
exit 0
