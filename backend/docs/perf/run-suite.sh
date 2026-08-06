#!/usr/bin/env bash
# run-suite.sh — 一键性能压测与报告体系总入口（task 202606100252，ADR 0017）。
#
# 端到端：预检 → 环境指纹 → 起隔离 perf 栈（cs-perf）→ 跑场景 → 采集指标 → 拐点/SLO 分析
#         → 生成报告（md + json）→ 焚毁栈（down -v + runner-gc）。
#
# 参数化（为未来 CI 化，退出码有意义）：
#   --scenarios <csv>   smoke,A,B,C,load,bench（默认 A,B,C,load,bench；smoke=极小真跑用于冒烟）
#   --languages <csv>   go,java,rust（默认 go；v1 phase-1）
#   --soak [hours]      跑 soak（剧本 D），默认关
#   --keep              不焚毁栈（调试用）
#   --output <dir>      报告输出目录（默认 docs/perf/reports）
#
# 退出码：0 全部场景 pass；1 有场景 fail；2 用法/预检错误；3 起栈失败。
#
# 隔离纪律：只用 cs-perf（端口偏移 + tmpfs），绝不碰主栈/CI test-stack。完整基线请机器空闲时跑。
set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SUITE_DIR="$REPO_ROOT/docs/perf/suite"
CAP_DIR="$REPO_ROOT/docs/perf/benchmarks/layer4_capacity"
STACK_SH="$SUITE_DIR/perf-stack.sh"

# ---------- defaults ----------
SCENARIOS="A,B,C,load,bench"
LANGUAGES="go"
SOAK_HOURS=""
KEEP=0
OUTPUT="$REPO_ROOT/docs/perf/reports"
PERF_API_URL="http://localhost:28080"
PERF_PROM_URL="http://localhost:29090"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --scenarios) SCENARIOS="$2"; shift 2;;
    --languages) LANGUAGES="$2"; shift 2;;
    --soak)      SOAK_HOURS="${2:-12}"; shift 2;;
    --keep)      KEEP=1; shift;;
    --output)    OUTPUT="$2"; shift 2;;
    -h|--help)   grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0;;
    *) echo "[run-suite] unknown arg: $1" >&2; exit 2;;
  esac
done

TS="$(date -u +%Y%m%dT%H%M%SZ)"
WORK="$OUTPUT/.work-$TS"
mkdir -p "$WORK"
SCEN_TMP="$WORK/scenarios.ndjson"; : > "$SCEN_TMP"
ANALYSIS_JSON="$WORK/analysis.json"; echo '{}' > "$ANALYSIS_JSON"
REPORT_MD="$OUTPUT/perf-$TS.md"
REPORT_JSON="$OUTPUT/perf-$TS.json"

log() { echo "[run-suite] $*" >&2; }

has_scenario() { [[ ",$SCENARIOS," == *",$1,"* ]]; }

# 是否需要起 perf 栈（bench 是纯 go 单测，不需要栈）。
NEEDS_STACK=0
for s in smoke A B C load; do has_scenario "$s" && NEEDS_STACK=1; done

TORN=0
teardown() {
  [[ "$TORN" == "1" ]] && return 0
  TORN=1
  if [[ "$NEEDS_STACK" == "1" && "$KEEP" != "1" ]]; then
    log "teardown: 焚毁 cs-perf 栈（down -v）+ runner-gc"
    bash "$STACK_SH" down-perf || true
    [[ -f "$REPO_ROOT/deployments/ci/runner-gc.sh" ]] && bash "$REPO_ROOT/deployments/ci/runner-gc.sh" || true
  elif [[ "$KEEP" == "1" ]]; then
    log "teardown 跳过（--keep）。手动焚毁：bash $STACK_SH down-perf"
  fi
}
trap teardown EXIT

# ---------- 预检 ----------
log "预检工具…"
need_tool() { command -v "$1" >/dev/null || { log "缺少必需工具：$1"; exit 2; }; }
need_tool jq; need_tool python3; need_tool docker; need_tool curl
if has_scenario A || has_scenario B || has_scenario C || has_scenario load; then need_tool k6; fi
# 资源忙提醒（不强制）：主栈/CI runner 在跑时建议挑空闲时段。
if docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^codescalpel-'; then
  log "WARN: 检测到主栈容器在跑（codescalpel-*）。perf 栈端口/数据隔离，但 CPU/IO 共享——建议机器空闲时跑完整基线。"
fi

SUITE_START_TS=0

# ---------- 起栈 + 登录 ----------
TOKEN=""
if [[ "$NEEDS_STACK" == "1" ]]; then
  log "起隔离 perf 栈 cs-perf（build + wait）…"
  if ! bash "$STACK_SH" up-perf; then log "起栈失败"; exit 3; fi
  SUITE_START_TS="$(date +%s)"
  log "登录 perf-server 拿 token…"
  curl -fsS -o "$WORK/login.json" -X POST "$PERF_API_URL/api/v1/auth/login" \
    -H 'Content-Type: application/json' \
    -d '{"email":"admin@codescalpel.local","password":"Admin123456!"}' || { log "登录失败"; exit 3; }
  TOKEN="$(jq -r '.token' "$WORK/login.json")"
  [[ -n "$TOKEN" && "$TOKEN" != "null" ]] || { log "未拿到 token"; cat "$WORK/login.json" >&2; exit 3; }
  log "token ok (${#TOKEN} chars)"
fi

# ---------- 环境指纹 ----------
log "采集环境指纹 → env.json"
bash "$SUITE_DIR/collect-env.sh" "$WORK/env.json" || log "collect-env 非致命失败"

# ---------- 场景记录辅助 ----------
add_scenario() { # name status duration knee summary
  jq -nc --arg n "$1" --arg st "$2" --arg d "$3" --arg k "$4" --arg s "$5" \
    '{name:$n, status:$st, duration_s:($d|tonumber? // $d), knee:$k, summary:$s}' >> "$SCEN_TMP"
}

# 生成一个极小 Go 项目 ZIP（smoke 用，避免依赖网络 corpus）
make_tiny_go_zip() {
  local dir="$WORK/tiny-go" zip="$WORK/tiny-go.zip"
  rm -rf "$dir"; mkdir -p "$dir"
  cat > "$dir/go.mod" <<'EOF'
module tiny

go 1.21
EOF
  cat > "$dir/main.go" <<'EOF'
package main

import "fmt"

func greet(name string) string { return "hi " + name }

func main() { fmt.Println(greet("scalpel")) }
EOF
  ( cd "$WORK" && zip -qr "tiny-go.zip" "tiny-go" )
  echo "$zip"
}

set_analysis() { # key value(json-string)
  local tmp; tmp="$(jq --arg k "$1" --arg v "$2" '.[$k]=$v' "$ANALYSIS_JSON")"
  echo "$tmp" > "$ANALYSIS_JSON"
}

# 拐点分析：导出某指标在 [t0,t1] 的时序 CSV → detect-knee.py → 回填 knee 值。
# 复用 export-prom-csv.sh + detect-knee.py（design §5，不重造）。echo knee 值或 "-"。
run_knee() { # label promql primary_col t0 t1
  local label="$1" promql="$2" col="$3" t0="$4" t1="$5"
  local csv="$WORK/knee-$label.csv" out="$WORK/knee-$label.json" knee="-"
  PROM_URL="$PERF_PROM_URL" bash "$CAP_DIR/scripts/export-prom-csv.sh" \
    "$promql" "$t0" "$t1" 5 "$csv" "$col" >/dev/null 2>&1 || { echo "-"; return 0; }
  if python3 "$CAP_DIR/scripts/detect-knee.py" --input "$csv" --primary-col "$col" \
      --criteria-file "$CAP_DIR/config/criteria.json" > "$out" 2>/dev/null; then
    knee="$(jq -r '.knee.primary_value_at_end // "-"' "$out" 2>/dev/null)"
  else
    knee="$(jq -r '.knee.primary_value_at_end // "no-knee"' "$out" 2>/dev/null || echo '-')"
  fi
  echo "${knee:--}"
}

poll_job() { # token jobId timeout_s -> echoes final status
  local tok="$1" jid="$2" deadline=$(( $(date +%s) + ${3:-300} )) st="unknown"
  while [[ "$(date +%s)" -lt "$deadline" ]]; do
    st="$(curl -fsS "$PERF_API_URL/api/v1/jobs/$jid" -H "Authorization: Bearer $tok" \
      | jq -r '.status // "unknown"' 2>/dev/null || echo unknown)"
    case "$st" in
      success|completed|failed|error|cancelled) echo "$st"; return 0;;
    esac
    sleep 5
  done
  echo "$st"
}

# ---------- 场景：smoke（极小真跑，证明 API→worker→neo4j→prometheus 全链路）----------
run_smoke() {
  local t0 t1 zip pid jid st
  t0="$(date +%s)"
  log "[smoke] seed 1 个 go 项目（tiny zip）"
  zip="$(make_tiny_go_zip)"
  if ! ( cd "$WORK" && API_URL="$PERF_API_URL" PROJECTS_PER_LANG=1 LANGUAGES=go \
        ZIP_PATH="$zip" CORPUS_DIR="$WORK" OUT_ENV="$WORK/.env.capacity" \
        bash "$CAP_DIR/scripts/setup-projects.sh" >"$WORK/smoke-setup.log" 2>&1 ); then
    t1="$(date +%s)"; log "[smoke] setup-projects 失败"; tail -5 "$WORK/smoke-setup.log" >&2
    add_scenario smoke fail "$((t1-t0))" "-" "setup-projects 失败，见 smoke-setup.log"; return 1
  fi
  # shellcheck disable=SC1090
  source "$WORK/.env.capacity"
  pid="$(echo "$PROJECT_IDS_GO" | cut -d, -f1)"
  [[ -n "$pid" ]] || { t1="$(date +%s)"; add_scenario smoke fail "$((t1-t0))" "-" "无 go project id"; return 1; }
  log "[smoke] 触发 analyze project=$pid"
  jid="$(curl -fsS -X POST "$PERF_API_URL/api/v1/projects/$pid/analyze" \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -d '{"language":"go","force":true}' | jq -r '.id // empty')"
  if [[ -z "$jid" ]]; then
    t1="$(date +%s)"; add_scenario smoke fail "$((t1-t0))" "-" "analyze 未返回 job id"; return 1
  fi
  log "[smoke] 轮询 job=$jid（最多 300s）"
  st="$(poll_job "$TOKEN" "$jid" 300)"
  t1="$(date +%s)"
  if [[ "$st" == "success" || "$st" == "completed" ]]; then
    add_scenario smoke pass "$((t1-t0))" "-" "analyze job=$jid 终态=$st（全链路通）"; return 0
  fi
  add_scenario smoke fail "$((t1-t0))" "-" "analyze job=$jid 终态=$st"; return 1
}

# ---------- 场景：bench（纯 go 单测微基准，无需栈）----------
run_bench() {
  local t0 t1 rc
  t0="$(date +%s)"
  log "[bench] make bench（go 单元微基准）"
  if ( cd "$REPO_ROOT" && make bench >"$WORK/bench.log" 2>&1 ); then rc=0; else rc=1; fi
  t1="$(date +%s)"
  if [[ "$rc" == "0" ]]; then
    add_scenario bench pass "$((t1-t0))" "-" "make bench 通过（详见 bench.log，.tmp/bench_latest.txt）"
  else
    add_scenario bench fail "$((t1-t0))" "-" "make bench 失败（见 bench.log）"
  fi
  return "$rc"
}

# ---------- 重场景（完整基线；smoke 不跑，仅 wiring 正确，留给空闲时段）----------
run_capacity_A() {
  local t0 t1; t0="$(date +%s)"
  log "[A] storage 容量 ramp（完整 70min，仅完整基线跑）"
  ( cd "$REPO_ROOT" && API_URL="$PERF_API_URL" AUTH_TOKEN="$TOKEN" \
      PROJECT_IDS="${PROJECT_IDS:-}" make capacity-A >"$WORK/capacity-A.log" 2>&1 )
  local rc=$?; t1="$(date +%s)"
  add_scenario A "$([[ $rc == 0 ]] && echo pass || echo fail)" "$((t1-t0))" "-" "见 capacity-A.log"
  return $rc
}
run_capacity_B() {
  local lang t0 t1 rc=0
  for lang in ${LANGUAGES//,/ }; do
    t0="$(date +%s)"
    log "[B] 单语言并发 lang=$lang"
    ( cd "$REPO_ROOT" && API_URL="$PERF_API_URL" AUTH_TOKEN="$TOKEN" \
        PROJECT_IDS_GO="${PROJECT_IDS_GO:-}" PROJECT_IDS_JAVA="${PROJECT_IDS_JAVA:-}" PROJECT_IDS_RUST="${PROJECT_IDS_RUST:-}" \
        make capacity-B LANGUAGE="$lang" >"$WORK/capacity-B-$lang.log" 2>&1 )
    local r=$?; t1="$(date +%s)"; [[ $r != 0 ]] && rc=1
    local knee; knee="$(run_knee "B-$lang" "codescalpel_worker_job_queue_depth{language=\"$lang\"}" pending_jobs "$t0" "$t1")"
    set_analysis "c_max_$lang" "$knee"
    add_scenario "B-$lang" "$([[ $r == 0 ]] && echo pass || echo fail)" "$((t1-t0))" "$knee" "queue_depth 拐点 primary=$knee；见 capacity-B-$lang.log"
  done
  return $rc
}
run_capacity_C() {
  local t0 t1; t0="$(date +%s)"
  log "[C] 多语言混合并发"
  ( cd "$REPO_ROOT" && API_URL="$PERF_API_URL" AUTH_TOKEN="$TOKEN" make capacity-C >"$WORK/capacity-C.log" 2>&1 )
  local rc=$?; t1="$(date +%s)"
  local knee; knee="$(run_knee "C" 'sum(codescalpel_worker_job_queue_depth)' pending_jobs "$t0" "$t1")"
  set_analysis "c_max_mixed" "$knee"
  add_scenario C "$([[ $rc == 0 ]] && echo pass || echo fail)" "$((t1-t0))" "$knee" "混合 queue_depth 拐点 primary=$knee；见 capacity-C.log"
  return $rc
}
run_load() {
  local t0 t1 pid; t0="$(date +%s)"
  pid="$(echo "${PROJECT_IDS_GO:-}" | cut -d, -f1)"
  log "[load] layer2 mixed workload（SLO）project=$pid"
  ( cd "$REPO_ROOT" && API_URL="$PERF_API_URL" AUTH_TOKEN="$TOKEN" PROJECT_ID="$pid" \
      make bench-load >"$WORK/load.log" 2>&1 )
  local rc=$?; t1="$(date +%s)"
  add_scenario load "$([[ $rc == 0 ]] && echo pass || echo fail)" "$((t1-t0))" "-" "见 load.log"
  return $rc
}

# ---------- 跑场景 ----------
OVERALL_RC=0
has_scenario smoke && { run_smoke || OVERALL_RC=1; }
has_scenario A     && { run_capacity_A || OVERALL_RC=1; }
has_scenario B     && { run_capacity_B || OVERALL_RC=1; }
has_scenario C     && { run_capacity_C || OVERALL_RC=1; }
has_scenario load  && { run_load || OVERALL_RC=1; }
has_scenario bench && { run_bench || OVERALL_RC=1; }

# ---------- 采集指标 ----------
METRICS_JSON="$WORK/metrics.json"
if [[ "$NEEDS_STACK" == "1" ]]; then
  END_TS="$(date +%s)"
  log "采集 prometheus 指标 [$SUITE_START_TS → $END_TS]"
  PERF_PROM_URL="$PERF_PROM_URL" bash "$SUITE_DIR/collect-metrics.sh" \
    --start "$SUITE_START_TS" --end "$END_TS" --step 5 --out "$METRICS_JSON" --prom "$PERF_PROM_URL" \
    || log "collect-metrics 非致命失败（栈可能已停）"
fi
[[ -f "$METRICS_JSON" ]] || echo '{}' > "$METRICS_JSON"

# ---------- 汇总 scenarios.json + analysis ----------
SCEN_JSON="$WORK/scenarios.json"
RUN_MODE="manual"; has_scenario smoke && RUN_MODE="smoke"
jq -s --arg ts "$TS" --arg scn "$SCENARIOS" --arg langs "$LANGUAGES" --arg mode "$RUN_MODE" \
  --slurpfile analysis "$ANALYSIS_JSON" \
  '{mode:$mode, run_id:$ts,
    args:{scenarios:$scn, languages:$langs},
    scenarios:., analysis:($analysis[0] // {})}' "$SCEN_TMP" > "$SCEN_JSON"

# ---------- 生成报告 ----------
log "生成报告 → $REPORT_MD / $REPORT_JSON"
python3 "$SUITE_DIR/gen-report.py" \
  --env "$WORK/env.json" --metrics "$METRICS_JSON" --scenarios "$SCEN_JSON" \
  --out-md "$REPORT_MD" --out-json "$REPORT_JSON" || { log "gen-report 失败"; exit 1; }

log "完成。报告：$REPORT_MD"
log "场景结果：$(jq -s -c 'map({name,status})' "$SCEN_TMP" 2>/dev/null)"
teardown
exit "$OVERALL_RC"
