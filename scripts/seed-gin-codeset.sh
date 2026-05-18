#!/usr/bin/env bash
# seed-gin-codeset.sh — 默认样例：把 github.com/gin-gonic/gin 上传到 Codesets
#
# 前置：drawv3-smoke（或任何包含 server + MinIO 的 code-scalpel 部署）已起。
# 用法：
#   SERVER=http://localhost:8280 ./scripts/seed-gin-codeset.sh
#
# 5 步流程：
#   1. POST /api/v1/auth/login            拿 token
#   2. git clone --depth=1                浅克隆 gin
#   3. zip -rq                            打包
#   4. POST /api/v1/projects              创建 Project 行
#   5. POST /projects/:id/upload-url      拿 presigned PUT
#      PUT <presigned-url>                上传 zip
#      POST /projects/:id/upload-complete 确认
#   6. POST /projects/:id/analyze         触发 code_analysis job（best-effort）

set -euo pipefail

SERVER=${SERVER:-http://localhost:8280}
EMAIL=${EMAIL:-admin@codescalpel.local}
PASSWORD=${PASSWORD:-Admin123456!}
GIN_GIT_URL=${GIN_GIT_URL:-https://github.com/gin-gonic/gin}
PROJECT_NAME=${PROJECT_NAME:-"gin (default sample)"}

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

echo "## 1. 登录"
TOKEN=$(curl -fsS -X POST "$SERVER/api/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" \
  | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])')
echo "   token len = ${#TOKEN}"

echo "## 2. git clone --depth=1 $GIN_GIT_URL"
git clone --depth=1 --quiet "$GIN_GIT_URL" "$TMP/gin"
rm -rf "$TMP/gin/.git"

echo "## 3. zip 打包"
(cd "$TMP" && zip -rq gin.zip gin)
ZIP_SIZE=$(stat -c%s "$TMP/gin.zip" 2>/dev/null || stat -f%z "$TMP/gin.zip")
echo "   zip size = $ZIP_SIZE bytes"

echo "## 4. POST /api/v1/projects"
PROJECT_RESPONSE=$(curl -fsS -X POST "$SERVER/api/v1/projects" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"name\":\"$PROJECT_NAME\",\"visibility\":\"private\",\"source_type\":\"zip_upload\",\"language\":\"go\",\"description\":\"github.com/gin-gonic/gin shallow clone — default deployment sample (task 202605181059)\"}")
PROJECT_ID=$(echo "$PROJECT_RESPONSE" | python3 -c 'import json,sys;print(json.load(sys.stdin)["id"])')
echo "   project id = $PROJECT_ID"

echo "## 5a. POST /projects/$PROJECT_ID/upload-url"
UPLOAD_RESPONSE=$(curl -fsS -X POST "$SERVER/api/v1/projects/$PROJECT_ID/upload-url" \
  -H "Authorization: Bearer $TOKEN")
UPLOAD_URL=$(echo "$UPLOAD_RESPONSE" | python3 -c 'import json,sys;print(json.load(sys.stdin)["upload_url"])')
OBJECT_KEY=$(echo "$UPLOAD_RESPONSE" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("object_key",""))')
echo "   upload url host: $(echo "$UPLOAD_URL" | sed -E 's|^https?://([^/]+).*|\1|')"

echo "## 5b. PUT upload zip"
curl -fsS -X PUT --upload-file "$TMP/gin.zip" "$UPLOAD_URL" > /dev/null
echo "   PUT OK"

echo "## 5c. POST /projects/$PROJECT_ID/upload-complete"
if [ -n "$OBJECT_KEY" ]; then
  curl -fsS -X POST "$SERVER/api/v1/projects/$PROJECT_ID/upload-complete" \
    -H "Authorization: Bearer $TOKEN" \
    -H 'Content-Type: application/json' \
    -d "{\"object_key\":\"$OBJECT_KEY\"}" > /dev/null
else
  curl -fsS -X POST "$SERVER/api/v1/projects/$PROJECT_ID/upload-complete" \
    -H "Authorization: Bearer $TOKEN" \
    -H 'Content-Type: application/json' \
    -d '{}' > /dev/null
fi
echo "   upload-complete OK"

echo "## 6. POST /projects/$PROJECT_ID/analyze (best-effort)"
curl -sS -X POST "$SERVER/api/v1/projects/$PROJECT_ID/analyze" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"language":"go"}' || echo "   analyze enqueue 失败（非阻塞）"

echo
echo "✅ Seeded gin project: $PROJECT_NAME"
echo "   id   = $PROJECT_ID"
echo "   url  = $SERVER/api/v1/projects/$PROJECT_ID"
echo "   UI   = http://localhost:3200/codesets/$PROJECT_ID"
