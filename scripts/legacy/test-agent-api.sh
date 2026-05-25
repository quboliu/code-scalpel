#!/bin/bash
# Agent API 功能测试脚本
# 测试 P0-P3 全部已接入组件

set -e

BASE_URL="http://localhost:8080"
PROJECT_ID="c80b4d45-8ef2-4212-b331-416d62651122"

# 登录获取 token
TOKEN=$(curl -s -X POST ${BASE_URL}/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@codescalpel.local","password":"Admin123456!"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

if [ -z "$TOKEN" ]; then
  echo "FAIL: 无法获取 token"
  exit 1
fi
echo "✅ 登录成功"

AUTH="-H \"Authorization: Bearer $TOKEN\""

# 辅助函数
api() {
  curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" "$@"
}

PASS=0
FAIL=0
pass() { echo "✅ $1"; PASS=$((PASS+1)); }
fail() { echo "❌ $1: $2"; FAIL=$((FAIL+1)); }

# ===========================================================================
# 1. 基础 API 测试
# ===========================================================================

echo ""
echo "=== 1. 基础 API 测试 ==="

# 1.1 列出工具
TOOLS=$(api ${BASE_URL}/api/v1/agent/tools)
TOOL_COUNT=$(echo "$TOOLS" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d) if isinstance(d,list) else len(d.get('tools',[])))" 2>/dev/null)
if [ "$TOOL_COUNT" -gt 0 ] 2>/dev/null; then
  pass "列出工具: 共 $TOOL_COUNT 个"
else
  fail "列出工具" "$TOOLS"
fi

# 1.2 列出历史 sessions
SESSIONS=$(api ${BASE_URL}/api/v1/projects/${PROJECT_ID}/agent/sessions)
echo "  历史 sessions: $(echo "$SESSIONS" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d) if isinstance(d,list) else 'N/A')" 2>/dev/null || echo 'N/A')"

# ===========================================================================
# 2. Ask (自由问答) — 测试 native tool_use loop 核心路径
# ===========================================================================

echo ""
echo "=== 2. Ask 自由问答 (native tool_use loop) ==="

# 2.1 发起问答
ASK_RESP=$(api -X POST ${BASE_URL}/api/v1/projects/${PROJECT_ID}/agent/ask \
  -d "{\"query\":\"这个项目有哪些包？列出前5个。\"}")
SESSION_ID=$(echo "$ASK_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('session_id',''))" 2>/dev/null)

if [ -n "$SESSION_ID" ] && [ "$SESSION_ID" != "" ]; then
  pass "Ask 发起成功: session=$SESSION_ID"
else
  fail "Ask 发起" "$ASK_RESP"
  SESSION_ID=""
fi

# 2.2 SSE 流式监听（后台收集事件，最多等60秒）
if [ -n "$SESSION_ID" ]; then
  echo "  监听 SSE 事件..."
  SSE_LOG="/tmp/agent_sse_test_$$.log"
  timeout 90 curl -s -N -H "Authorization: Bearer $TOKEN" \
    "${BASE_URL}/api/v1/agent/sessions/${SESSION_ID}/stream" \
    > "$SSE_LOG" 2>/dev/null &
  SSE_PID=$!

  # 等待 session 完成
  for i in $(seq 1 60); do
    sleep 2
    STATUS=$(api ${BASE_URL}/api/v1/agent/sessions/${SESSION_ID} \
      | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
    if [ "$STATUS" = "success" ] || [ "$STATUS" = "failed" ]; then
      break
    fi
  done

  kill $SSE_PID 2>/dev/null || true
  wait $SSE_PID 2>/dev/null || true

  # 2.3 检查 session 结果
  SESS_DETAIL=$(api ${BASE_URL}/api/v1/agent/sessions/${SESSION_ID})
  FINAL_STATUS=$(echo "$SESS_DETAIL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
  STEP_COUNT=$(echo "$SESS_DETAIL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('step_count',0))" 2>/dev/null)
  RESULT_LEN=$(echo "$SESS_DETAIL" | python3 -c "import sys,json; print(len(json.load(sys.stdin).get('result','')))" 2>/dev/null)

  if [ "$FINAL_STATUS" = "success" ]; then
    pass "Ask 完成: status=$FINAL_STATUS, steps=$STEP_COUNT, result=${RESULT_LEN}字符"
  else
    fail "Ask 完成" "status=$FINAL_STATUS"
  fi

  # 2.4 检查 SSE 事件类型
  if [ -f "$SSE_LOG" ]; then
    EVENT_TYPES=$(grep "^event:" "$SSE_LOG" | sort -u | tr '\n' ', ' || echo "none")
    echo "  SSE 事件类型: $EVENT_TYPES"

    # 检查关键事件
    if grep -q "event: text_delta\|event:text_delta" "$SSE_LOG" 2>/dev/null; then
      pass "SSE text_delta 事件"
    else
      # 有些简单查询可能没有 text_delta
      echo "  ⚠️  SSE 中没有 text_delta（可能查询太简单）"
    fi

    if grep -q "event: tool_use\|event:tool_use" "$SSE_LOG" 2>/dev/null; then
      pass "SSE tool_use 事件"
    fi

    if grep -q "event: tool_result\|event:tool_result" "$SSE_LOG" 2>/dev/null; then
      pass "SSE tool_result 事件"
    fi

    if grep -q "event: session_done\|event:session_done" "$SSE_LOG" 2>/dev/null; then
      pass "SSE session_done 事件"
    fi

    if grep -q "event: step_start\|event:step_start" "$SSE_LOG" 2>/dev/null; then
      pass "SSE step_start 事件"
    fi

    if grep -q "event: step_complete\|event:step_complete" "$SSE_LOG" 2>/dev/null; then
      pass "SSE step_complete 事件"
    fi

    # 检查新增事件
    if grep -q "tool_use_summary" "$SSE_LOG" 2>/dev/null; then
      pass "SSE tool_use_summary 事件 (P1-新增)"
    else
      echo "  ⚠️  SSE 中没有 tool_use_summary（可能无工具调用）"
    fi

    rm -f "$SSE_LOG"
  fi

  # 2.5 检查 steps
  STEPS=$(api ${BASE_URL}/api/v1/agent/sessions/${SESSION_ID}/steps)
  STEPS_COUNT=$(echo "$STEPS" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d) if isinstance(d,list) else 0)" 2>/dev/null)
  if [ "$STEPS_COUNT" -gt 0 ] 2>/dev/null; then
    pass "Steps 查询: 共 $STEPS_COUNT 步"
  fi
fi

# ===========================================================================
# 3. Strategy 分析 — 测试 System Prompt Builder + 并发工具执行
# ===========================================================================

echo ""
echo "=== 3. Strategy 分析 (architecture_review) ==="

ANALYZE_RESP=$(api -X POST ${BASE_URL}/api/v1/projects/${PROJECT_ID}/agent/analyze \
  -d "{\"strategy\":\"architecture_review\"}")
STRAT_SESSION=$(echo "$ANALYZE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('session_id',''))" 2>/dev/null)

if [ -n "$STRAT_SESSION" ] && [ "$STRAT_SESSION" != "" ]; then
  pass "Strategy 分析发起: session=$STRAT_SESSION"

  # 等待完成（最多120秒）
  for i in $(seq 1 60); do
    sleep 2
    STATUS=$(api ${BASE_URL}/api/v1/agent/sessions/${STRAT_SESSION} \
      | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
    if [ "$STATUS" = "success" ] || [ "$STATUS" = "failed" ]; then
      break
    fi
  done

  STRAT_DETAIL=$(api ${BASE_URL}/api/v1/agent/sessions/${STRAT_SESSION})
  STRAT_STATUS=$(echo "$STRAT_DETAIL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
  STRAT_STEPS=$(echo "$STRAT_DETAIL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('step_count',0))" 2>/dev/null)
  STRAT_TOKENS=$(echo "$STRAT_DETAIL" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('total_prompt_tokens',0)+d.get('total_completion_tokens',0))" 2>/dev/null)

  if [ "$STRAT_STATUS" = "success" ]; then
    pass "Strategy 完成: steps=$STRAT_STEPS, tokens=$STRAT_TOKENS"
  else
    fail "Strategy 完成" "status=$STRAT_STATUS"
  fi
else
  fail "Strategy 发起" "$ANALYZE_RESP"
fi

# ===========================================================================
# 4. Tool Result Budget 测试 — 大结果查询
# ===========================================================================

echo ""
echo "=== 4. Tool Result Budget (大结果查询) ==="

BUDGET_RESP=$(api -X POST ${BASE_URL}/api/v1/projects/${PROJECT_ID}/agent/ask \
  -d "{\"query\":\"请用 execute_cypher 查询所有节点（不限制数量），展示完整数据。\"}")
BUDGET_SESSION=$(echo "$BUDGET_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('session_id',''))" 2>/dev/null)

if [ -n "$BUDGET_SESSION" ]; then
  pass "大结果查询发起: session=$BUDGET_SESSION"

  for i in $(seq 1 60); do
    sleep 2
    STATUS=$(api ${BASE_URL}/api/v1/agent/sessions/${BUDGET_SESSION} \
      | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
    if [ "$STATUS" = "success" ] || [ "$STATUS" = "failed" ]; then
      break
    fi
  done

  # 检查 steps 中是否有 tool-result-preview 标记（说明 result budget 生效）
  STEPS=$(api ${BASE_URL}/api/v1/agent/sessions/${BUDGET_SESSION}/steps)
  HAS_PREVIEW=$(echo "$STEPS" | python3 -c "
import sys,json
steps = json.load(sys.stdin)
if isinstance(steps, list):
    for s in steps:
        output = s.get('tool_output','')
        if 'tool-result-preview' in output or '已保存' in output or '已截断' in output:
            print('yes')
            break
    else:
        print('no')
else:
    print('no')
" 2>/dev/null)

  if [ "$HAS_PREVIEW" = "yes" ]; then
    pass "Tool Result Budget 生效: 大结果被持久化/截断"
  else
    echo "  ⚠️  未触发 result budget（可能结果不够大）"
  fi

  # 检查持久化文件
  PERSIST_DIR="/tmp/code-scalpel/tool-results/${BUDGET_SESSION}"
  if [ -d "$PERSIST_DIR" ]; then
    FILE_COUNT=$(ls "$PERSIST_DIR" 2>/dev/null | wc -l)
    pass "结果持久化: $FILE_COUNT 个文件在 $PERSIST_DIR"
  fi
fi

# ===========================================================================
# 5. 汇总
# ===========================================================================

echo ""
echo "========================================"
echo "测试完成: ✅ $PASS 通过 / ❌ $FAIL 失败"
echo "========================================"

exit $FAIL
