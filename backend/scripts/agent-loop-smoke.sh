#!/usr/bin/env bash
# agent-loop-smoke.sh —— native tool-use 循环（pkg/agent runNativeLoop + roundProducer）
# 的真实 deployed endpoint 症状级冒烟。固化于 task 202606081214-unify-native-tool-use-loop。
#
# 它打 *真实* 在跑的 server（默认 :8080），跑两条路径并断言 SSE 事件序列：
#   1) public Cody（无 auth，工具被过滤为空集）→ 验证 streamingProducer 的
#      text_delta 实时转发 + EndTurn → session_done。
#   2) authed agent ask（demo admin）→ 验证 streaming + 共享循环体的工具执行
#      （tool_use_start / step_start / tool_use / tool_result / tool_use_summary），并以
#      同一 conversation_id 续问一轮，验证 durable ContextSession replay。
#
# 绝不模拟（CLAUDE.md 调试纪律 / memory feedback_verify_real_not_simulate）。
#
# 前置：栈已起且 server healthy。若需带本地改动重建 server：
#   docker compose -f deployments/docker-compose.yml up -d --build server
#
# LLM 凭证：server 自带——repo 根 `.api_key`（provider=value 多行，DeepSeek）经
#   compose 挂载到 /app/.api_key:ro（docker-compose.yml 第 180 行）。本脚本不碰它，
#   也不 echo 任何凭证（memory feedback_llm_creds_handling）。
#
# 用法：
#   scripts/agent-loop-smoke.sh                 # 用默认 :8080 + demo admin
#   BASE=http://localhost:8080 PID=<uuid> scripts/agent-loop-smoke.sh
# 环境变量：
#   BASE   server 基址（默认 http://localhost:8080）
#   PID    指定要问的 project（默认自动取 /projects 第一个；需已分析出图谱）
#   DEMO_USER_EMAIL / DEMO_USER_PASSWORD  demo 账户（默认同 internal/config/config.go 的 seed 默认）
set -euo pipefail

BASE="${BASE:-http://localhost:8080}"
API="$BASE/api/v1"
EMAIL="${DEMO_USER_EMAIL:-admin@codescalpel.local}"
PASSWORD="${DEMO_USER_PASSWORD:-Admin123456!}"   # config.go DEMO_USER_PASSWORD 的 envDefault；非生产密钥
PUB_TIMEOUT="${PUB_TIMEOUT:-60}"
TOOL_TIMEOUT="${TOOL_TIMEOUT:-150}"

red()  { printf '\033[31m%s\033[0m\n' "$*"; }
grn()  { printf '\033[32m%s\033[0m\n' "$*"; }
info() { printf '\033[36m%s\033[0m\n' "$*"; }

fail() { red "FAIL: $*"; exit 1; }

# jget KEY <<< json  —— 无 jq 依赖的极简取值（仅取 "KEY":"VALUE" 字符串）
jget() { grep -o "\"$1\":\"[^\"]*\"" | head -1 | cut -d'"' -f4; }

info "== 0. server 健康检查 =="
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/health" || true)
[ "$code" = "200" ] || fail "server $BASE/health 返回 $code（栈是否起？）"
grn "  server healthy ($BASE)"

info "== 1. public Cody 流式（EndTurn 路径，无工具）=="
sid=$(curl -s -X POST "$API/cody/public/chat" -H 'Content-Type: application/json' \
  -d '{"message":"用一句话解释什么是知识图谱"}' | jget session_id)
[ -n "$sid" ] || fail "public chat 未返回 session_id"
pub_events=$(curl -s --max-time "$PUB_TIMEOUT" -N "$API/cody/public/stream/$sid" | grep -E '^event:' | sed 's/^event: //')
echo "$pub_events" | uniq -c | sed 's/^/    /'
echo "$pub_events" | grep -q '^text_delta$'   || fail "public 路径无 text_delta（streamingProducer 未转发增量）"
echo "$pub_events" | grep -q '^session_done$' || fail "public 路径无 session_done（EndTurn 未收尾）"
grn "  public streaming EndTurn 路径 OK"

info "== 2. authed agent ask（streaming + 工具执行路径）=="
tok=$(curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" | jget token)
[ -n "$tok" ] || fail "登录失败（demo 账户？DEMO_USER_PASSWORD？）"
grn "  登录成功（token 已获取，不回显）"

pid="${PID:-}"
if [ -z "$pid" ]; then
  pid=$(curl -s "$API/projects?limit=1" -H "Authorization: Bearer $tok" | jget id)
fi
[ -n "$pid" ] || fail "找不到可用 project（先分析一个项目出图谱，或指定 PID）"
info "  使用 project: $pid"

conversation_id=$(cat /proc/sys/kernel/random/uuid)
sid=$(curl -s -X POST "$API/projects/$pid/agent/ask" -H "Authorization: Bearer $tok" \
  -H 'Content-Type: application/json' \
  -d "{\"query\":\"这个项目里有哪些主要的包/模块？用 list_packages 工具查一下并列出来。\",\"conversation_id\":\"$conversation_id\"}" | jget session_id)
[ -n "$sid" ] || fail "ask 未返回 session_id"
tool_events=$(curl -s --max-time "$TOOL_TIMEOUT" -N "$API/agent/sessions/$sid/stream" \
  -H "Authorization: Bearer $tok" | grep -E '^event:' | sed 's/^event: //')
echo "$tool_events" | uniq -c | sed 's/^/    /'

# 断言：streaming 生成阶段 + 共享循环体工具阶段 + 收尾。
for ev in text_delta tool_use_start step_start tool_use step_complete tool_result tool_use_summary session_done; do
  echo "$tool_events" | grep -q "^$ev\$" || fail "工具路径缺少事件: $ev"
done
grn "  authed 工具路径 OK（含 tool_use_summary —— streaming 收敛后新增能力）"

info "== 3. 同 conversation_id 续问（durable replay）=="
sid=$(curl -s -X POST "$API/projects/$pid/agent/ask" -H "Authorization: Bearer $tok" \
  -H 'Content-Type: application/json' \
  -d "{\"query\":\"基于上一轮已查到的包信息，用一句话总结。\",\"conversation_id\":\"$conversation_id\"}" | jget session_id)
[ -n "$sid" ] || fail "续问未返回 session_id"
resume_events=$(curl -s --max-time "$TOOL_TIMEOUT" -N "$API/agent/sessions/$sid/stream" \
  -H "Authorization: Bearer $tok" | grep -E '^event:' | sed 's/^event: //')
echo "$resume_events" | uniq -c | sed 's/^/    /'
echo "$resume_events" | grep -q '^text_delta$'   || fail "续问路径无 text_delta"
echo "$resume_events" | grep -q '^session_done$' || fail "续问路径无 session_done"
grn "  durable replay 续问 OK"

grn "== ALL SMOKE CHECKS PASSED =="
