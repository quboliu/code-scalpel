#!/usr/bin/env bash
#
# reseed-zod-track1.sh
# -----------------------------------------------------------------------------
# 用新 worker-ts（Track 1 修复：按目录派包 + 排除 node_modules/编译器 lib）重生成
# zod (default sample) 项目的代码 facts，并验证 Track 1 在 live 上生效。
#
# 背景：zod 的 facts 是 2026-05-28 旧 worker-ts 一次性 job 的冻结输出（345 个文件
# 全归到单一扁平 package `source`，且混入 TS 编译器自带的 node_modules/typescript/lib
# 的 lib.*.d.ts）。server 重启不会重跑 worker（seed 幂等：已有匹配 fingerprint 的
# 成功 job 就跳过），所以新 worker 代码虽已在容器里，zod facts 仍是旧的。
#
# 本脚本只做一件事：给 zod 项目插入一个新的 pending typescript job 并 NOTIFY，
# 让已在运行的 worker-ts（dist 已含 Track 1）重新分析 zod 源码，覆盖写 Neo4j。
#
# === 安全（必读）===
#   - 默认 DRY-RUN（只读）：只做体检 + 打印当前坏状态 + 打印将要执行的 SQL，绝不写库。
#   - 只有显式 `CONFIRM_RESEED=1` 才执行写操作（INSERT pending job + pg_notify）。
#   - 写操作只动 Postgres 的 jobs 表（插入 1 行 pending job），不直接写 Neo4j；
#     Neo4j 的覆盖写由 worker 的 WriteIRIncremental 完成（ClearProject 语义见下）。
#   - 本脚本由 HOST 在 review 后运行。不跑 docker compose up/recreate，不重建镜像。
#
# === 用法 ===
#   只读体检（安全，可反复跑）：
#       bash reseed-zod-track1.sh
#   真正重生成（HOST review 后）：
#       CONFIRM_RESEED=1 bash reseed-zod-track1.sh
#
# 凭证：ADMIN_PASSWORD / PG 密码只走环境变量与进程内存，绝不 echo / 落盘。
# -----------------------------------------------------------------------------
set -euo pipefail

# ---- 可用环境变量覆盖的配置 ----
API="${CS_API:-http://localhost:8080/api/v1}"
PROJECT_ID="${ZOD_PROJECT_ID:-ba927a56-422f-4b14-ac05-af72bc28f7f1}"
PG_CONTAINER="${PG_CONTAINER:-codescalpel-postgres}"
WORKER_TS_CONTAINER="${WORKER_TS_CONTAINER:-codescalpel-worker-ts}"
PG_USER="${PG_USER:-postgres}"
PG_DB="${PG_DB:-codescalpel}"
PG_PASSWORD="${PG_PASSWORD:-postgres}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@codescalpel.local}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-Admin123456!}"
LANG_KEY="typescript"
WORKER_DIST="${WORKER_DIST:-/opt/worker-ts/dist/index.js}"
POLL_TIMEOUT="${POLL_TIMEOUT:-1800}"   # 轮询 job 完成的最长秒数
POLL_INTERVAL="${POLL_INTERVAL:-10}"

CONFIRM_RESEED="${CONFIRM_RESEED:-0}"

# Track 1 通过判据（可覆盖）
MIN_REAL_PACKAGES="${MIN_REAL_PACKAGES:-2}"   # file_count>0 的真实目录 package 数下限

log()  { printf '%s %s\n' "[$(date +%H:%M:%S)]" "$*"; }
fail() { printf '\033[31m[FAIL]\033[0m %s\n' "$*" >&2; exit 1; }
ok()   { printf '\033[32m[OK]\033[0m %s\n' "$*"; }

# ---- 只读快照：登录 + 读 packages + 读 code projection，输出一行 JSON ----
# token / 密码只在 python 进程内（从环境变量读），不进 argv、不打印。
api_snapshot() {
  CS_API="$API" CS_PID="$PROJECT_ID" CS_EMAIL="$ADMIN_EMAIL" CS_PW="$ADMIN_PASSWORD" \
  python3 - <<'PY'
import os, json, urllib.request
api = os.environ['CS_API']; pid = os.environ['CS_PID']
email = os.environ['CS_EMAIL']; pw = os.environ['CS_PW']

def post(path, body):
    req = urllib.request.Request(api + path, data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json'}, method='POST')
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)

def get(path, token):
    req = urllib.request.Request(api + path, headers={'Authorization': 'Bearer ' + token})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)

def walk_strings(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for v in o.values():
            yield from walk_strings(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk_strings(v)

out = {'ok': False}
try:
    tok = post('/auth/login', {'email': email, 'password': pw}).get('token', '')
    if not tok:
        out['error'] = 'login returned empty token'
        print(json.dumps(out)); raise SystemExit(0)

    pkgs = get('/projects/%s/graph/analysis/packages' % pid, tok)
    if not isinstance(pkgs, list):
        pkgs = pkgs.get('packages', []) if isinstance(pkgs, dict) else []
    real = [p for p in pkgs if (p.get('file_count') or 0) > 0]
    real_sorted = sorted(real, key=lambda p: -(p.get('file_count') or 0))
    # package 路径层面的泄漏（理论上 Track 1 后为 0）
    pkg_leak = [p for p in pkgs if 'node_modules' in str(p.get('path', '')) or 'typescript/lib' in str(p.get('path', ''))]

    # 节点层面的泄漏扫描：用 code projection（用户实际看到的"活"视图，已过滤 :Deleted）
    proj = get('/projects/%s/graph/code' % pid, tok)
    nodes = proj.get('nodes', []) or []
    # 判据 marker：Track 1 完全排除 node_modules；任何节点字符串含 node_modules 即泄漏。
    leak = set()
    for n in nodes:
        for s in walk_strings(n):
            if 'node_modules' in s or 'typescript/lib/lib.' in s:
                leak.add(s[:140])

    out = {
        'ok': True,
        'all_packages': len(pkgs),
        'real_packages': len(real),
        'top_real_packages': [
            {'path': p.get('path'), 'files': p.get('file_count'), 'funcs': p.get('function_count')}
            for p in real_sorted[:8]
        ],
        'pkg_path_leak': len(pkg_leak),
        'node_count': len(nodes),
        'node_leak_count': len(leak),
        'node_leak_samples': list(leak)[:6],
        'analyzed_at': (proj.get('project') or {}).get('analyzedAt'),
    }
except Exception as e:  # noqa
    out['error'] = '%s: %s' % (type(e).__name__, e)
print(json.dumps(out))
PY
}

# 从一行 JSON 里取字段
jget() { python3 -c "import sys,json;print(json.load(sys.stdin).get('$1',''))"; }

pg_read() {  # 只读 SQL（SELECT）
  docker exec -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" \
    psql -U "$PG_USER" -d "$PG_DB" -tAc "$1"
}

# print_snapshot：人读详情打到 stderr，stdout 只回传一行 JSON 供调用方捕获。
print_snapshot() {  # $1 = 标签
  local label="$1" snap
  snap="$(api_snapshot)"
  local okflag; okflag="$(printf '%s' "$snap" | jget ok)"
  if [ "$okflag" != "True" ]; then
    log "[$label] 快照失败：$(printf '%s' "$snap" | jget error)" >&2
    printf '%s' "$snap"
    return 1
  fi
  log "[$label] all_packages=$(printf '%s' "$snap" | jget all_packages) real_packages=$(printf '%s' "$snap" | jget real_packages) node_count=$(printf '%s' "$snap" | jget node_count) node_leak_count=$(printf '%s' "$snap" | jget node_leak_count) analyzed_at=$(printf '%s' "$snap" | jget analyzed_at)" >&2
  printf '%s' "$snap" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   top real packages (file_count>0):')
for p in d.get('top_real_packages',[]):
    print('     files=%-4s funcs=%-4s %r' % (p['files'], p['funcs'], p['path']))
if d.get('node_leak_samples'):
    print('   node leak samples (node_modules/typescript-lib):')
    for s in d['node_leak_samples']:
        print('     LEAK:', s)
" >&2
  printf '%s' "$snap"   # stdout 只回传原始 JSON
}

# =============================================================================
# 1) 只读体检
# =============================================================================
log "=== 体检（只读）==="

# 1a. worker-ts 容器在跑，且部署的 dist 已含 Track 1 标记
if ! docker ps --format '{{.Names}}' | grep -qx "$WORKER_TS_CONTAINER"; then
  fail "worker-ts 容器 $WORKER_TS_CONTAINER 未运行"
fi
markers="$(docker exec "$WORKER_TS_CONTAINER" sh -c "grep -c 'packageKeyForRel\|isExternalPath\|isProjectSourceFile' '$WORKER_DIST' 2>/dev/null || echo 0")"
if [ "${markers:-0}" -lt 3 ]; then
  fail "部署的 $WORKER_DIST 不含 Track 1 标记（grep=$markers）。请先重建 worker-ts 镜像再跑本脚本。"
fi
ok "worker-ts 运行中，dist 含 Track 1 标记（grep=$markers）"

# 1b. 无活跃（pending/processing）typescript job，避免和别的分析撞车
active="$(pg_read "SELECT count(*) FROM jobs WHERE language='${LANG_KEY}' AND status IN ('pending','processing');")"
if [ "${active:-0}" != "0" ]; then
  fail "已存在 $active 个活跃 typescript job，先等它跑完再重生成"
fi
ok "无活跃 typescript job"

# 1c. zod 现状 + 已有成功 job 的 commit_hash（复用以保持 seed 幂等）
existing_commit="$(pg_read "SELECT commit_hash FROM jobs WHERE project_id='${PROJECT_ID}' AND language='${LANG_KEY}' AND status='success' ORDER BY created_at DESC LIMIT 1;" | head -n1)"
log "zod 现有成功 job commit_hash（复用）：${existing_commit:-<空>}"

log "--- 重生成前（BEFORE）---"
before="$(print_snapshot BEFORE)" || fail "BEFORE 快照失败，API 不可达？"

# =============================================================================
# 2) DRY-RUN 默认在此停手
# =============================================================================
RESEED_SQL="INSERT INTO jobs (project_id, status, job_type, priority, language, commit_hash) VALUES ('${PROJECT_ID}', 'pending', 'code_analysis', 5, '${LANG_KEY}', '${existing_commit}'); SELECT pg_notify('job_ready_${LANG_KEY}', '${LANG_KEY}');"

if [ "$CONFIRM_RESEED" != "1" ]; then
  echo
  log "=== DRY-RUN（未写库）==="
  echo "将要执行的写操作（仅在 CONFIRM_RESEED=1 时运行）："
  echo "  docker exec -e PGPASSWORD=*** $PG_CONTAINER psql -U $PG_USER -d $PG_DB -c \\"
  echo "    \"$RESEED_SQL\""
  echo
  echo "确认无误后，HOST 运行： CONFIRM_RESEED=1 bash $(basename "$0")"
  exit 0
fi

# =============================================================================
# 3) 触发重生成（写操作，仅 CONFIRM_RESEED=1）
# =============================================================================
echo
log "=== CONFIRM_RESEED=1：插入 pending job + NOTIFY ==="
docker exec -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" \
  psql -U "$PG_USER" -d "$PG_DB" -v ON_ERROR_STOP=1 -c "$RESEED_SQL" >/dev/null
ok "已插入 pending typescript job 并 pg_notify('job_ready_${LANG_KEY}')"

# =============================================================================
# 4) 轮询 job 直到终态
# =============================================================================
log "=== 轮询 job 状态（最长 ${POLL_TIMEOUT}s）==="
deadline=$(( $(date +%s) + POLL_TIMEOUT ))
status=""
while :; do
  row="$(pg_read "SELECT status, progress, coalesce(error_message,'') FROM jobs WHERE project_id='${PROJECT_ID}' AND language='${LANG_KEY}' ORDER BY created_at DESC LIMIT 1;" | head -n1)"
  status="${row%%|*}"
  rest="${row#*|}"; progress="${rest%%|*}"; errmsg="${rest#*|}"
  log "job status=${status} progress=${progress}%"
  case "$status" in
    success) ok "job 成功"; break ;;
    failed|timeout) fail "job ${status}: ${errmsg}" ;;
  esac
  if [ "$(date +%s)" -ge "$deadline" ]; then
    fail "轮询超时（${POLL_TIMEOUT}s），最后 status=${status}"
  fi
  sleep "$POLL_INTERVAL"
done

# =============================================================================
# 5) 重生成后验证（fail-closed）
# =============================================================================
echo
log "--- 重生成后（AFTER）---"
after="$(print_snapshot AFTER)" || fail "AFTER 快照失败"

real_after="$(printf '%s' "$after" | jget real_packages)"
leak_after="$(printf '%s' "$after" | jget node_leak_count)"
pkgleak_after="$(printf '%s' "$after" | jget pkg_path_leak)"

echo
log "=== Track 1 live 判据 ==="
pass=1
if [ "${real_after:-0}" -ge "$MIN_REAL_PACKAGES" ]; then
  ok "真实目录 package 数 = ${real_after} (>= ${MIN_REAL_PACKAGES}) —— 不再是单一扁平包"
else
  printf '\033[31m[FAIL]\033[0m 真实 package 数 = %s (< %s)\n' "${real_after}" "$MIN_REAL_PACKAGES"; pass=0
fi
if [ "${leak_after:-1}" = "0" ] && [ "${pkgleak_after:-1}" = "0" ]; then
  ok "无 node_modules/typescript-lib 泄漏（node_leak=0, pkg_path_leak=0）"
else
  printf '\033[31m[FAIL]\033[0m 仍有泄漏：node_leak=%s pkg_path_leak=%s\n' "${leak_after}" "${pkgleak_after}"; pass=0
fi

[ "$pass" = "1" ] || fail "Track 1 验证未通过"
echo
ok "Track 1 已在 zod 上 live 生效：多目录 package + 零 lib 泄漏"
