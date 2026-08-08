#!/usr/bin/env bash
# Space 模块端到端验收测试脚本
#
# 用法示例：
# API_BASE=http://localhost:8080/api/v1 \
# EMAIL=admin@codescalpel.local \
# PASSWORD=Admin123456! \
# bash scripts/space-acceptance-test.sh
#
# 以下变量可通过环境变量覆盖：API_BASE、EMAIL、PASSWORD

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
MONOREPO_ROOT="$(cd "$BACKEND_ROOT/.." && pwd)"
# shellcheck source=../../scripts/deployment-paths.sh
source "$MONOREPO_ROOT/scripts/deployment-paths.sh"
DEFAULT_SEED_ASSETS_DIR="$CS_WORKSPACE_ROOT/data/code-scalpel-seed-assets"
FRONTEND_DIR="$(cs_require_workspace_path CS_FRONTEND_DIR "${CS_FRONTEND_DIR:-$MONOREPO_ROOT/frontend}")"
SYNTHETIC_FIXTURE_DIR="$MONOREPO_ROOT/.scratchpad/space-acceptance-fixtures"

API_BASE=${API_BASE:-http://localhost:8080/api/v1}
EMAIL=${EMAIL:-admin@codescalpel.local}
PASSWORD=${PASSWORD:-Admin123456!}

CODESET_NAME="space-acceptance"
ACCEPTANCE_ROOT="space-acceptance-acceptance-root"
CODESET_ID=""
TOKEN=""
HTTP_STATUS=""
HTTP_BODY=""
PASS_COUNT=0
FAIL_COUNT=0
LAST_ERROR=""

create_synthetic_image_fixtures() {
  mkdir -p "$SYNTHETIC_FIXTURE_DIR"
  python3 - "$SYNTHETIC_FIXTURE_DIR" <<'PY'
import base64
import pathlib
import sys

target = pathlib.Path(sys.argv[1])
target.joinpath("pixel.png").write_bytes(base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
))
target.joinpath("pixel.jpg").write_bytes(base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAEf/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAf/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k="
))
PY
}

url_encode() {
  local value=$1
  python3 - <<'PY' "${value}"
import urllib.parse
import sys

print(urllib.parse.quote(sys.argv[1]))
PY
}

json_string() {
  local value=$1
  python3 - <<'PY' "${value}"
import json
import sys
print(json.dumps(sys.argv[1]))
PY
}

json_get() {
  local payload=$1
  local expr=$2

  python3 - "$expr" "$payload" <<'PY'
import json
import sys

def resolve(data, expr):
    current = data
    for part in expr.split("."):
        if not part:
            continue
        if isinstance(current, list):
            try:
                idx = int(part)
            except ValueError:
                return ""
            if idx < 0 or idx >= len(current):
                return ""
            current = current[idx]
            continue
        if not isinstance(current, dict):
            return ""
        if part not in current:
            return ""
        current = current[part]
    if current is None:
        return ""
    if isinstance(current, (dict, list)):
        return json.dumps(current)
    return str(current)

expr = sys.argv[1]
try:
    payload = json.loads(sys.argv[2])
except Exception:
    sys.exit(0)

print(resolve(payload, expr))
PY
}

tree_contains_path() {
  local payload=$1
  local target=$2

  python3 - "$target" "$payload" <<'PY'
import json
import sys

target = sys.argv[1]


def walk(node):
    if not isinstance(node, dict):
        return False
    if node.get("path") == target:
        return True
    for child in node.get("children", []):
        if walk(child):
            return True
    return False

try:
    payload = json.loads(sys.argv[2])
except Exception:
    print("false")
    sys.exit(0)

root = payload
if isinstance(payload, dict) and isinstance(payload.get("root"), dict):
    root = payload["root"]

print("true" if walk(root) else "false")
PY
}

make_item_payload() {
  local path=$1
  local item_type=$2
  local content=${3-}

  if [ "$item_type" = "directory" ]; then
    cat <<PY
{"path":$(json_string "$path"),"item_type":"directory"}
PY
    return
  fi

  cat <<PY
{"path":$(json_string "$path"),"item_type":"file","content":$(json_string "$content")}
PY
}

make_update_payload() {
  local content=$1
  local base_revision_id=${2-}

  if [ -n "$base_revision_id" ]; then
    cat <<PY
{"content":$(json_string "$content"),"base_revision_id":$(json_string "$base_revision_id")}
PY
    return
  fi

  cat <<PY
{"content":$(json_string "$content")}
PY
}

make_codeset_payload() {
  local name=$1
  local visibility=$2
  local source_type=$3
  local language=$4

  cat <<PY
{"name":$(json_string "$name"),"description":"Space acceptance suite","visibility":$(json_string "$visibility"),"source_type":$(json_string "$source_type"),"language":$(json_string "$language")}
PY
}

json_find_id_by_name() {
  local payload=$1
  local name=$2

  python3 - "$name" "$payload" <<'PY'
import json
import sys

target = sys.argv[1]
try:
    data = json.loads(sys.argv[2])
except Exception:
    print("")
    sys.exit(0)

candidates = []
if isinstance(data, dict):
    if isinstance(data.get("projects"), list):
        candidates = data.get("projects")
    elif isinstance(data.get("codesets"), list):
        candidates = data.get("codesets")
    elif isinstance(data.get("id"), str) and isinstance(data.get("name"), str):
        candidates = [data]
elif isinstance(data, list):
    candidates = data

for item in candidates:
    if isinstance(item, dict) and item.get("name") == target:
        print(item.get("id", ""))
        sys.exit(0)
print("")
PY
}

api_request() {
  local method=$1
  local path=$2
  local body=${3-}
  local content_type=${4-application/json}

  local tmp_body tmp_headers
  local rc

  tmp_body=$(mktemp)
  tmp_headers=$(mktemp)

  local -a args=( -sS -X "$method" "$API_BASE$path" -D "$tmp_headers" -o "$tmp_body" -w '%{http_code}' )
  if [ -n "$TOKEN" ]; then
    args+=( -H "Authorization: Bearer $TOKEN" )
  fi
  if [ -n "$body" ]; then
    args+=( -H "Content-Type: $content_type" -d "$body" )
  fi

  set +e
  HTTP_STATUS=$(curl "${args[@]}")
  rc=$?
  set -e

  HTTP_BODY=$(cat "$tmp_body")
  rm -f "$tmp_body" "$tmp_headers"

  if [ "$rc" -ne 0 ]; then
    HTTP_STATUS="000"
    HTTP_BODY=""
    return "$rc"
  fi

  return 0
}

login() {
  local payload
  payload=$(cat <<PY
{"email":$(json_string "$EMAIL"),"password":$(json_string "$PASSWORD")}
PY
)

  if ! api_request POST "/auth/login" "$payload"; then
    LAST_ERROR="login request failed"
    return 1
  fi

  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="login failed, status=$HTTP_STATUS"
    return 1
  fi

  TOKEN=$(json_get "$HTTP_BODY" token)
  if [ -z "$TOKEN" ]; then
    LAST_ERROR="login response missing token"
    return 1
  fi

  return 0
}

delete_path() {
  local target=$1
  local encoded
  encoded=$(url_encode "$target")

  api_request DELETE "/projects/$CODESET_ID/space/items?path=$encoded" >/dev/null 2>&1 || true
}

require_codeset() {
  CODESET_ID=""

  if api_request GET "/projects?page_size=200"; then
    if [ "$HTTP_STATUS" = "200" ]; then
      CODESET_ID=$(json_find_id_by_name "$HTTP_BODY" "$CODESET_NAME")
    fi
  fi

  if [ -z "$CODESET_ID" ] && api_request GET "/codesets"; then
    if [ "$HTTP_STATUS" = "200" ]; then
      CODESET_ID=$(json_find_id_by_name "$HTTP_BODY" "$CODESET_NAME")
    fi
  fi

  if [ -n "$CODESET_ID" ]; then
    return 0
  fi

  local payload
  payload=$(make_codeset_payload "$CODESET_NAME" "private" "zip_upload" "go")

  if api_request POST "/codesets" "$payload" && [ "$HTTP_STATUS" = "201" ]; then
    CODESET_ID=$(json_get "$HTTP_BODY" id)
  fi

  if [ -z "$CODESET_ID" ]; then
    payload=$(make_codeset_payload "$CODESET_NAME" "private" "zip_upload" "go")
    if ! api_request POST "/projects" "$payload"; then
      LAST_ERROR="create project request failed"
      return 1
    fi
    if [ "$HTTP_STATUS" != "201" ]; then
      LAST_ERROR="create project failed, status=$HTTP_STATUS"
      return 1
    fi
    CODESET_ID=$(json_get "$HTTP_BODY" id)
  fi

  if [ -z "$CODESET_ID" ]; then
    LAST_ERROR="unable to create or find codeset"
    return 1
  fi

  return 0
}

ensure_root() {
  delete_path "$ACCEPTANCE_ROOT"

  local payload
  payload=$(make_item_payload "$ACCEPTANCE_ROOT" directory)
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create root failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ] && [ "$HTTP_STATUS" != "409" ]; then
    LAST_ERROR="create root failed, status=$HTTP_STATUS"
    return 1
  fi

  return 0
}

run_test_case() {
  local test_name=$1
  LAST_ERROR=""
  local rc

  # An `if cmd; then` form suppresses errexit for cmd itself. We rely on this
  # because api_request() flips set -e back on unconditionally; wrapping the
  # test call in `if … fi` is the only place set -e cannot escape from.
  if "$test_name"; then
    rc=0
  else
    rc=$?
  fi

  if [ "$rc" -eq 0 ]; then
    echo "[PASS] $test_name"
    PASS_COUNT=$((PASS_COUNT + 1))
  else
    echo "[FAIL] $test_name: ${LAST_ERROR:-unknown}"
    FAIL_COUNT=$((FAIL_COUNT + 1))
  fi
  return 0
}

test_create_markdown() {
  local path="$ACCEPTANCE_ROOT/markdown/readme.md"
  local create_payload
  local update_payload
  local get_payload
  local encoded

  create_payload=$(make_item_payload "$path" file "# acceptance\n")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$create_payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if [ "$(json_get "$HTTP_BODY" item.file_kind)" != "markdown" ]; then
    LAST_ERROR="unexpected file kind"
    delete_path "$path"
    return 1
  fi

  encoded=$(url_encode "$path")
  update_payload=$(make_update_payload "# acceptance\nupdated\n" "$(json_get "$HTTP_BODY" item.current_revision_id)")
  if ! api_request PUT "/projects/$CODESET_ID/space/content?path=$encoded" "$update_payload"; then
    LAST_ERROR="update request failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="update failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if ! api_request GET "/projects/$CODESET_ID/space/content?path=$encoded"; then
    LAST_ERROR="get content request failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="get content failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if [ "$(json_get "$HTTP_BODY" content)" != "# acceptance\nupdated" ] && [ "$(json_get "$HTTP_BODY" content)" != "# acceptance\nupdated\n" ]; then
    LAST_ERROR="content mismatch"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

test_create_csv() {
  local path="$ACCEPTANCE_ROOT/tabular/data.csv"
  local create_payload
  local update_payload
  local encoded

  create_payload=$(make_item_payload "$path" file "name,score\nAlice,90\n")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$create_payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if [ "$(json_get "$HTTP_BODY" item.file_kind)" != "csv" ]; then
    LAST_ERROR="unexpected file kind"
    delete_path "$path"
    return 1
  fi

  encoded=$(url_encode "$path")
  update_payload=$(make_update_payload "name,score\nAlice,95\nBob,85\n" "$(json_get "$HTTP_BODY" item.current_revision_id)")
  if ! api_request PUT "/projects/$CODESET_ID/space/content?path=$encoded" "$update_payload"; then
    LAST_ERROR="update request failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="update failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if ! api_request GET "/projects/$CODESET_ID/space/content?path=$encoded"; then
    LAST_ERROR="get content request failed"
    delete_path "$path"
    return 1
  fi
  if [ "$(json_get "$HTTP_BODY" content)" != "name,score\nAlice,95\nBob,85\n" ]; then
    LAST_ERROR="content mismatch"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

# 通用上传 + 校验 file_kind 帮助器。被 svg / png / jpg 三个 upload 测试共用。
# 参数：$1 本地文件路径   $2 远端 path   $3 期望 file_kind
upload_and_check_kind() {
  local local_file=$1
  local remote_path=$2
  local expected_kind=$3
  local encoded

  if ! [ -f "$local_file" ]; then
    LAST_ERROR="local file missing: $local_file"
    return 1
  fi

  encoded=$(url_encode "$remote_path")
  local tmp_body tmp_headers rc
  tmp_body=$(mktemp)
  tmp_headers=$(mktemp)

  set +e
  curl -sS -X POST "$API_BASE/projects/$CODESET_ID/space/upload" \
    -H "Authorization: Bearer $TOKEN" \
    -F "file=@$local_file" \
    -F "path=$remote_path" \
    -D "$tmp_headers" -o "$tmp_body" -w '%{http_code}'
  rc=$?
  HTTP_STATUS=$(awk 'NR==1{print $2}' "$tmp_headers")
  HTTP_BODY=$(cat "$tmp_body")
  rm -f "$tmp_headers" "$tmp_body"
  set -e

  if [ "$rc" -ne 0 ]; then
    LAST_ERROR="upload request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="upload failed, status=$HTTP_STATUS"
    delete_path "$remote_path"
    return 1
  fi

  local kind
  kind=$(json_get "$HTTP_BODY" item.file_kind)
  if [ "$kind" != "$expected_kind" ]; then
    LAST_ERROR="file_kind expected '$expected_kind' got '$kind'"
    delete_path "$remote_path"
    return 1
  fi

  if ! api_request GET "/projects/$CODESET_ID/space/content?path=$encoded"; then
    LAST_ERROR="get content request failed"
    delete_path "$remote_path"
    return 1
  fi

  if [ -z "$(json_get "$HTTP_BODY" content)" ]; then
    LAST_ERROR="uploaded content empty"
    delete_path "$remote_path"
    return 1
  fi

  delete_path "$remote_path"
  return 0
}

test_upload_svg() {
  if [ ! -f "$FRONTEND_DIR/public/favicon.svg" ]; then
    LAST_ERROR="favicon.svg fixture missing"
    return 1
  fi
  upload_and_check_kind "$FRONTEND_DIR/public/favicon.svg" \
    "$ACCEPTANCE_ROOT/upload/favicon.svg" "svg"
}

test_upload_png() {
  upload_and_check_kind "$SYNTHETIC_FIXTURE_DIR/pixel.png" \
    "$ACCEPTANCE_ROOT/upload/space-1x1.png" "image"
}

test_upload_jpg() {
  upload_and_check_kind "$SYNTHETIC_FIXTURE_DIR/pixel.jpg" \
    "$ACCEPTANCE_ROOT/upload/space-1x1.jpg" "image"
}

test_create_drawio_empty() {
  local path="$ACCEPTANCE_ROOT/blank.drawio"
  local payload
  local encoded

  payload=$(make_item_payload "$path" file "")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  encoded=$(url_encode "$path")
  if ! api_request GET "/projects/$CODESET_ID/space/content?path=$encoded"; then
    LAST_ERROR="get content request failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="get content failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  # 空 .drawio 后端**预期返回空 content**：A4 修复让前端 DiagramEditor 在拿到
  # 空 content 时兜底渲染 defaultSource，不依赖后端给值。所以这里只断言 API
  # 通畅 + 文件被识别成 drawio kind 即可，不应要求 content 非空。
  local kind
  kind=$(json_get "$HTTP_BODY" item.file_kind)
  if [ "$kind" != "drawio" ]; then
    LAST_ERROR="file_kind expected 'drawio' got '$kind'"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

test_create_d2() {
  local path="$ACCEPTANCE_ROOT/schema.d2"
  local template="${CS_SEED_ASSETS_HOST_DIR:-$DEFAULT_SEED_ASSETS_DIR}/diagrams/node-edge.d2"
  local payload
  local encoded

  if [ ! -f "$template" ]; then
    LAST_ERROR="d2 template missing: $template"
    return 1
  fi

  payload=$(python3 -c 'import json
import sys

path = sys.argv[1]
template = sys.argv[2]

with open(template, "r", encoding="utf-8") as fp:
    content = fp.read()

print(json.dumps({
    "path": path,
    "item_type": "file",
    "content": content,
}))' "$path" "$template")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if [ "$(json_get "$HTTP_BODY" item.file_kind)" != "d2" ]; then
    LAST_ERROR="unexpected file kind"
    delete_path "$path"
    return 1
  fi

  encoded=$(url_encode "$path")
  if ! api_request GET "/projects/$CODESET_ID/space/content?path=$encoded"; then
    LAST_ERROR="get content request failed"
    delete_path "$path"
    return 1
  fi

  if [ -z "$(json_get "$HTTP_BODY" content)" ]; then
    LAST_ERROR="content empty"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

test_rename() {
  local from_path="$ACCEPTANCE_ROOT/rename/source.md"
  local to_path="$ACCEPTANCE_ROOT/rename/target.md"
  local payload
  local encoded

  payload=$(make_item_payload "$from_path" file "rename me")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$from_path"
    return 1
  fi

  payload=$(python3 - "$from_path" "$to_path" <<'PY'
import json
import sys
print(json.dumps({"from_path": sys.argv[1], "to_path": sys.argv[2]}))
PY
)

  if ! api_request POST "/projects/$CODESET_ID/space/items/rename" "$payload"; then
    LAST_ERROR="rename request failed"
    delete_path "$from_path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="rename failed, status=$HTTP_STATUS"
    delete_path "$from_path"
    return 1
  fi

  if ! api_request GET "/projects/$CODESET_ID/space/tree"; then
    LAST_ERROR="tree request failed"
    delete_path "$to_path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="tree request failed, status=$HTTP_STATUS"
    delete_path "$to_path"
    return 1
  fi

  if [ "$(tree_contains_path "$HTTP_BODY" "$to_path")" != "true" ]; then
    LAST_ERROR="target path missing"
    delete_path "$from_path"
    delete_path "$to_path"
    return 1
  fi
  if [ "$(tree_contains_path "$HTTP_BODY" "$from_path")" != "false" ]; then
    LAST_ERROR="source path still exists"
    delete_path "$to_path"
    return 1
  fi

  delete_path "$to_path"
  return 0
}

test_subtree_delete() {
  local dir_path="$ACCEPTANCE_ROOT/subtree"
  local path_a="$dir_path/a.md"
  local path_b="$dir_path/b.md"
  local payload
  local encoded

  payload=$(make_item_payload "$path_a" file "a")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create a request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create a failed, status=$HTTP_STATUS"
    delete_path "$dir_path"
    return 1
  fi

  payload=$(make_item_payload "$path_b" file "b")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create b request failed"
    delete_path "$dir_path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create b failed, status=$HTTP_STATUS"
    delete_path "$dir_path"
    return 1
  fi

  encoded=$(url_encode "$dir_path")
  if ! api_request DELETE "/projects/$CODESET_ID/space/items?path=$encoded"; then
    LAST_ERROR="delete subtree request failed"
    delete_path "$dir_path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="delete subtree failed, status=$HTTP_STATUS"
    delete_path "$dir_path"
    return 1
  fi

  local deleted_items
  deleted_items=$(json_get "$HTTP_BODY" deleted_items)
  if [ -z "$deleted_items" ] || [ "$deleted_items" -lt 2 ]; then
    LAST_ERROR="deleted_items not enough: ${deleted_items:-0}"
    return 1
  fi

  if ! api_request GET "/projects/$CODESET_ID/space/tree"; then
    LAST_ERROR="tree request failed"
    return 1
  fi
  if [ "$(tree_contains_path "$HTTP_BODY" "$path_a")" != "false" ]; then
    LAST_ERROR="a.md still exists after delete"
    return 1
  fi
  if [ "$(tree_contains_path "$HTTP_BODY" "$path_b")" != "false" ]; then
    LAST_ERROR="b.md still exists after delete"
    return 1
  fi

  delete_path "$dir_path"
  return 0
}

test_optimistic_lock() {
  local path="$ACCEPTANCE_ROOT/conflict.md"
  local payload
  local update_payload
  local encoded

  payload=$(make_item_payload "$path" file "v1")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  encoded=$(url_encode "$path")
  update_payload=$(make_update_payload "v2" "00000000-0000-0000-0000-000000000000")
  if ! api_request PUT "/projects/$CODESET_ID/space/content?path=$encoded" "$update_payload"; then
    LAST_ERROR="update request failed"
    delete_path "$path"
    return 1
  fi

  if [ "$HTTP_STATUS" != "409" ]; then
    LAST_ERROR="expected 409 conflict, got $HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

test_revisions() {
  local path="$ACCEPTANCE_ROOT/revisions.md"
  local payload
  local update_payload
  local encoded

  payload=$(make_item_payload "$path" file "v0")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  local item_id
  item_id=$(json_get "$HTTP_BODY" item.id)
  if [ -z "$item_id" ]; then
    LAST_ERROR="missing item id"
    delete_path "$path"
    return 1
  fi

  encoded=$(url_encode "$path")
  update_payload=$(make_update_payload "v1")
  if ! api_request PUT "/projects/$CODESET_ID/space/content?path=$encoded" "$update_payload"; then
    LAST_ERROR="update1 failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="update1 failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  update_payload=$(make_update_payload "v2")
  if ! api_request PUT "/projects/$CODESET_ID/space/content?path=$encoded" "$update_payload"; then
    LAST_ERROR="update2 failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="update2 failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  update_payload=$(make_update_payload "v3")
  if ! api_request PUT "/projects/$CODESET_ID/space/content?path=$encoded" "$update_payload"; then
    LAST_ERROR="update3 failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="update3 failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if ! api_request GET "/projects/$CODESET_ID/space/items/$item_id/revisions"; then
    LAST_ERROR="list revisions request failed"
    delete_path "$path"
    return 1
  fi
  if [ "$HTTP_STATUS" != "200" ]; then
    LAST_ERROR="list revisions failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if [ "$(json_get "$HTTP_BODY" total)" != "4" ]; then
    LAST_ERROR="expected 4 revisions, got $(json_get "$HTTP_BODY" total)"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

test_unknown_file_kind() {
  local path="$ACCEPTANCE_ROOT/unknown.xyz"
  local payload

  payload=$(make_item_payload "$path" file "mystery")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  if [ "$(json_get "$HTTP_BODY" item.file_kind)" != "unknown" ]; then
    LAST_ERROR="expected unknown file kind"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

# 创建文件 + 校验 file_kind 帮助器（被 graphviz / excalidraw 共用）
create_and_check_kind() {
  local path=$1
  local content=$2
  local expected_kind=$3
  local payload

  payload=$(make_item_payload "$path" file "$content")
  if ! api_request POST "/projects/$CODESET_ID/space/items" "$payload"; then
    LAST_ERROR="create request failed"
    return 1
  fi
  if [ "$HTTP_STATUS" != "201" ]; then
    LAST_ERROR="create failed, status=$HTTP_STATUS"
    delete_path "$path"
    return 1
  fi

  local kind
  kind=$(json_get "$HTTP_BODY" item.file_kind)
  if [ "$kind" != "$expected_kind" ]; then
    LAST_ERROR="file_kind expected '$expected_kind' got '$kind'"
    delete_path "$path"
    return 1
  fi

  delete_path "$path"
  return 0
}

test_create_graphviz() {
  local content='digraph G {
  A -> B
  B -> C
  A -> C [label="direct"]
}'
  create_and_check_kind "$ACCEPTANCE_ROOT/sample.dot" "$content" "graphviz"
}

test_create_excalidraw() {
  # Minimal valid Excalidraw JSON (version 2 schema)
  local content='{"type":"excalidraw","version":2,"source":"test","elements":[],"appState":{},"files":{}}'
  create_and_check_kind "$ACCEPTANCE_ROOT/sample.excalidraw" "$content" "excalidraw"
}

main() {
  create_synthetic_image_fixtures
  if ! login; then
    echo "[FAIL] login: $LAST_ERROR"
    return 1
  fi

  if ! require_codeset; then
    echo "[FAIL] require_codeset: $LAST_ERROR"
    return 1
  fi

  if ! ensure_root; then
    echo "[FAIL] ensure_root: $LAST_ERROR"
    return 1
  fi

  # 创建类（文本类 file kind 走 POST /items + content）
  run_test_case test_create_markdown
  run_test_case test_create_csv
  run_test_case test_create_drawio_empty
  run_test_case test_create_d2
  run_test_case test_create_graphviz
  run_test_case test_create_excalidraw
  run_test_case test_unknown_file_kind

  # 上传类（二进制走 POST /upload）
  run_test_case test_upload_svg
  run_test_case test_upload_png
  run_test_case test_upload_jpg

  # 跨实体操作类
  run_test_case test_rename
  run_test_case test_subtree_delete
  run_test_case test_optimistic_lock
  run_test_case test_revisions

  echo "pass: $PASS_COUNT"
  echo "fail: $FAIL_COUNT"

  if [ "$FAIL_COUNT" -eq 0 ]; then
    return 0
  fi

  return 1
}

main "$@"
