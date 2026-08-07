#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
FIXTURES_FILE="${AGENT_EVAL_FIXTURES_FILE:-}"
RUNS_DIR="${AGENT_EVAL_RUNS_DIR:-${SCRIPT_DIR}/runs}"
RUNS="${RUNS:-2}"
RETRY_LIMIT="${AGENT_EVAL_RETRY_LIMIT:-1}"

API_BASE="${CODE_SCALPEL_API_BASE:-http://localhost:8080/api/v1}"
EMAIL="${CODE_SCALPEL_EMAIL:-admin@codescalpel.local}"
PASSWORD="${CODE_SCALPEL_PASSWORD:-Admin123456!}"
TOKEN="${CODE_SCALPEL_TOKEN:-}"

LLM_PROVIDER="${LLM_PROVIDER:-deepseek}"
POLL_INTERVAL="${AGENT_EVAL_POLL_INTERVAL:-2}"
POLL_TIMEOUT_SECONDS="${AGENT_EVAL_POLL_TIMEOUT_SECONDS:-300}"

HTTP_STATUS=""
HTTP_BODY=""

usage() {
  cat <<'HELP'
用法：
  ./run.sh <fixture_id> <question_id> <arm>

示例：
  RUNS=2 ./run.sh gin-v1.10.0 gin-onboarding-01 baseline
  ./run.sh gin-v1.10.0 gin-onboarding-01 with-feature-x

参数：
  fixture_id    fixtures.yaml 里的 fixture.id
  question_id   fixtures.yaml 里的 question.id
  arm           baseline / with-feature-X

环境变量（可覆盖）：
  RUNS                             默认 2
  AGENT_EVAL_RETRY_LIMIT           默认 1
  AGENT_EVAL_FIXTURES_FILE         必填；仓库外 fixture/question YAML 路径
  AGENT_EVAL_RUNS_DIR              默认 scripts/agent-eval/runs
  CODE_SCALPEL_API_BASE            默认 http://localhost:8080/api/v1
  CODE_SCALPEL_EMAIL/PASSWORD       登录凭据
  CODE_SCALPEL_TOKEN                已有 Bearer token，优先使用
  LLM_PROVIDER                     deepseek / openai / anthropic
  AGENT_EVAL_MOCK=1                 仅用于测试，跳过真实 API
  AGENT_EVAL_POLL_INTERVAL          单位秒，默认 2
  AGENT_EVAL_POLL_TIMEOUT_SECONDS   默认 300
HELP
}

sanitize_filename() {
  local value=$1
  value=$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')
  value=$(printf '%s' "$value" | tr -cs 'a-zA-Z0-9._-' '-')
  value=${value#-}
  value=${value%-}
  printf '%s' "$value"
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
        return json.dumps(current, ensure_ascii=False)
    return str(current)


expr = sys.argv[1]
payload = sys.argv[2]
if not payload:
    print("")
    raise SystemExit
try:
    obj = json.loads(payload)
except Exception:
    print("")
    raise SystemExit
print(resolve(obj, expr))
PY
}

api_request() {
  local method=$1
  local path=$2
  local body=${3-}

  local tmp_body tmp_headers rc
  tmp_body=$(mktemp)
  tmp_headers=$(mktemp)

  local -a curl_cmd=(-sS -X "$method")
  if [[ -n "${TOKEN}" ]]; then
    curl_cmd+=(-H "Authorization: Bearer ${TOKEN}")
  fi
  curl_cmd+=(
    -H "Content-Type: application/json"
    -D "$tmp_headers"
    -o "$tmp_body"
    -w "%{http_code}"
    "${API_BASE}${path}"
  )
  if [[ -n "$body" ]]; then
    curl_cmd+=(-d "$body")
  fi

  set +e
  HTTP_STATUS=$(curl "${curl_cmd[@]}")
  rc=$?
  set -e
  HTTP_BODY=$(cat "$tmp_body")
  rm -f "$tmp_body" "$tmp_headers"

  if [[ $rc -ne 0 ]]; then
    HTTP_STATUS="000"
    return "$rc"
  fi
  return 0
}

login_if_needed() {
  if [[ -n "${TOKEN}" ]]; then
    return 0
  fi

  local payload
  payload=$(python3 - "$EMAIL" "$PASSWORD" <<'PY'
import json
import sys
print(json.dumps({"email": sys.argv[1], "password": sys.argv[2]}))
PY
)

  if ! api_request POST "/auth/login" "$payload"; then
    echo "登录请求失败"
    return 1
  fi
  if [[ "${HTTP_STATUS}" != "200" ]]; then
    echo "登录失败：HTTP ${HTTP_STATUS}"
    return 1
  fi

  TOKEN=$(json_get "${HTTP_BODY}" token)
  if [[ -z "${TOKEN}" ]]; then
    echo "登录成功但未返回 token"
    return 1
  fi
  return 0
}

load_fixture_question() {
  local fixture_id=$1
  local question_id=$2
  local -a fields

  if ! mapfile -t fields < <(python3 - "${FIXTURES_FILE}" "${fixture_id}" "${question_id}" <<'PY'
import json
import re
import sys


def parse_yaml(path):
    with open(path, "r", encoding="utf-8") as fp:
        lines = fp.readlines()

    fixtures = []
    current_fixture = None
    current_question = None
    in_questions = False
    in_keywords = False

    def strip_value(v):
        if v is None:
            return ""
        v = v.strip()
        if len(v) >= 2 and ((v[0] == v[-1] and v[0] in ("'", '"'))):
            v = v[1:-1]
        return v

    for raw in lines:
        line = raw.rstrip("\n")
        if not line.strip() or line.lstrip().startswith("#"):
            continue

        m = re.match(r"^  - id:\s*(.+)$", line)
        if m:
            current_fixture = {
                "id": strip_value(m.group(1)),
                "project_id": "",
                "project_name": "",
                "source_archive": "",
                "questions": [],
            }
            fixtures.append(current_fixture)
            in_questions = False
            in_keywords = False
            current_question = None
            continue

        if current_fixture is None:
            continue

        m = re.match(r"^    questions:\s*$", line)
        if m:
            in_questions = True
            in_keywords = False
            current_question = None
            continue

        m = re.match(r"^    ([^:]+):\s*(.*)$", line)
        if m and not in_questions:
            current_fixture[m.group(1).strip()] = strip_value(m.group(2))
            continue

        m = re.match(r"^      - id:\s*(.+)$", line)
        if m and in_questions:
            current_question = {"id": strip_value(m.group(1)), "reference_answer_keywords": []}
            current_fixture["questions"].append(current_question)
            in_keywords = False
            continue

        m = re.match(r"^        reference_answer_keywords:\s*$", line)
        if m and current_question is not None:
            in_keywords = True
            continue

        m = re.match(r"^          -\s*(.+)$", line)
        if m and current_question is not None and in_keywords:
            current_question["reference_answer_keywords"].append(strip_value(m.group(1)))
            continue

        m = re.match(r"^        ([^:]+):\s*(.*)$", line)
        if m and current_question is not None:
            current_question[m.group(1).strip()] = strip_value(m.group(2))
            in_keywords = False
            continue

        in_keywords = False

    return {"fixtures": fixtures}


def main():
    fixtures_path = sys.argv[1]
    fixture_id = sys.argv[2]
    question_id = sys.argv[3]
    data = parse_yaml(fixtures_path)

    fixture = None
    for f in data.get("fixtures", []):
        if f.get("id") == fixture_id:
            fixture = f
            break
    if fixture is None:
        return 1

    question = None
    for q in fixture.get("questions", []):
        if q.get("id") == question_id:
            question = q
            break
    if question is None:
        return 1

    print(fixture.get("project_id", "") or "")
    print(fixture.get("project_name", "") or "")
    print(fixture.get("source_archive", "") or "")
    print(question.get("category", "") or "")
    print(question.get("question", "") or "")
    print(json.dumps(question.get("reference_answer_keywords", []), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
); then
    echo "fixtures.yaml 解析失败"
    return 1
  fi

  if (( ${#fields[@]} < 6 )); then
    echo "未找到 fixture=${fixture_id}, question=${question_id}"
    return 1
  fi

  FIXTURE_PROJECT_ID="${fields[0]}"
  FIXTURE_PROJECT_NAME="${fields[1]}"
  FIXTURE_SOURCE_ARCHIVE="${fields[2]}"
  QUESTION_CATEGORY="${fields[3]}"
  QUESTION_TEXT="${fields[4]}"
  QUESTION_KEYWORDS_JSON="${fields[5]}"
}

estimate_cost() {
  local prompt_tokens=$1
  local completion_tokens=$2
  local input_price=""
  local output_price=""

  case "${LLM_PROVIDER}" in
    deepseek|DEEPSEEK|DeepSeek)
      input_price="${DEEPSEEK_PRICE_INPUT_PER_1K:-0.14}"
      output_price="${DEEPSEEK_PRICE_OUTPUT_PER_1K:-0.28}"
      ;;
    openai|OPENAI|OpenAI)
      input_price="${OPENAI_PRICE_INPUT_PER_1K:-0.15}"
      output_price="${OPENAI_PRICE_OUTPUT_PER_1K:-0.60}"
      ;;
    anthropic|ANTHROPIC|Anthropic)
      input_price="${ANTHROPIC_PRICE_INPUT_PER_1K:-0.005}"
      output_price="${ANTHROPIC_PRICE_OUTPUT_PER_1K:-0.025}"
      ;;
    *)
      input_price="${GENERIC_PRICE_INPUT_PER_1K:-0}"
      output_price="${GENERIC_PRICE_OUTPUT_PER_1K:-0}"
      ;;
  esac

  python3 - "$prompt_tokens" "$completion_tokens" "$input_price" "$output_price" <<'PY'
import sys

prompt = int(sys.argv[1])
completion = int(sys.argv[2])
input_price = float(sys.argv[3])
output_price = float(sys.argv[4])
cost = (prompt / 1000.0) * input_price + (completion / 1000.0) * output_price
print(f"{cost:.6f}")
PY
}

now_ms() {
  date +%s%3N
}

run_once() {
  local run_index=$1
  local fixture_id=$2
  local question_id=$3
  local arm=$4
  local attempt=$5

  local project_id="${FIXTURE_PROJECT_ID}"
  local question_text="${QUESTION_TEXT}"
  local question_category="${QUESTION_CATEGORY}"
  local question_keywords_json="${QUESTION_KEYWORDS_JSON}"

  local prompt_tokens=0
  local completion_tokens=0
  local tool_calls=0
  local wall_clock_ms=0
  local status="unknown"
  local result_text=""
  local error_message=""
  local cost="0"
  local session_id
  local result_json
  local session_status
  local timestamp
  local start_ms

  timestamp=$(date -u +%Y%m%dT%H%M%S)

  if [[ "${AGENT_EVAL_MOCK:-0}" == "1" ]]; then
    prompt_tokens=$((120 + RANDOM % 80))
    completion_tokens=$((40 + RANDOM % 30))
    tool_calls=$((2 + RANDOM % 4))
    wall_clock_ms=$((800 + RANDOM % 600))
    status="success"
    result_text="mock answer for ${question_id} with arm ${arm}; contains: middleware handler router"
    cost=$(estimate_cost "${prompt_tokens}" "${completion_tokens}")
  else
    if ! login_if_needed; then
      echo "token 准备失败" >&2
      return 1
    fi

    if [[ -z "${project_id}" ]]; then
      echo "fixture ${fixture_id} 未配置 project_id，当前实现不支持按名称自动创建/匹配" >&2
      return 1
    fi

    local ask_payload
    ask_payload=$(python3 - "$question_text" "$arm" <<'PY'
import json
import sys

print(json.dumps({"query": sys.argv[1], "options": {"arm": sys.argv[2]}}, ensure_ascii=False))
PY
)

    if ! api_request POST "/projects/${project_id}/agent/ask" "$ask_payload"; then
      echo "agent/ask 请求失败" >&2
      return 1
    fi
    if [[ "${HTTP_STATUS}" != "202" ]]; then
      echo "agent/ask 返回异常：HTTP ${HTTP_STATUS}" >&2
      return 1
    fi

    session_id=$(json_get "${HTTP_BODY}" session_id)
    if [[ -z "${session_id}" ]]; then
      echo "agent/ask 返回缺少 session_id" >&2
      return 1
    fi

    start_ms=$(now_ms)
    while true; do
      if ! api_request GET "/agent/sessions/${session_id}"; then
        return 1
      fi
      if [[ "${HTTP_STATUS}" != "200" ]]; then
        echo "查询会话失败：HTTP ${HTTP_STATUS}" >&2
        return 1
      fi

      session_status=$(json_get "${HTTP_BODY}" status)
      if [[ "${session_status}" == "success" || "${session_status}" == "failed" || "${session_status}" == "cancelled" || "${session_status}" == "relayed" ]]; then
        result_json="${HTTP_BODY}"
        break
      fi

      wall_clock_ms=$(( $(now_ms) - start_ms ))
      if (( wall_clock_ms >= POLL_TIMEOUT_SECONDS * 1000 )); then
        echo "agent session timeout: ${session_id}" >&2
        return 1
      fi
      sleep "${POLL_INTERVAL}"
    done

    wall_clock_ms=$(( $(now_ms) - start_ms ))
    status="${session_status}"
    result_text=$(json_get "${result_json}" result)
    error_message=$(json_get "${result_json}" error_message)
    prompt_tokens=$(json_get "${result_json}" total_prompt_tokens)
    completion_tokens=$(json_get "${result_json}" total_completion_tokens)
    tool_calls=$(json_get "${result_json}" total_tool_calls)

    if [[ -z "${prompt_tokens}" ]]; then
      prompt_tokens=0
    fi
    if [[ -z "${completion_tokens}" ]]; then
      completion_tokens=0
    fi
    if [[ -z "${tool_calls}" ]]; then
      tool_calls=0
    fi
    if [[ -z "${error_message}" ]]; then
      error_message=""
    fi

    cost=$(estimate_cost "${prompt_tokens}" "${completion_tokens}")
  fi

  local total_tokens=$((prompt_tokens + completion_tokens))
  local safe_fixture
  local safe_question
  local safe_arm
  local run_path
  safe_fixture="$(sanitize_filename "${fixture_id}")"
  safe_question="$(sanitize_filename "${question_id}")"
  safe_arm="$(sanitize_filename "${arm}")"
  run_path="${RUNS_DIR}/${safe_fixture}-${safe_question}-${safe_arm}-${timestamp}-run${run_index}-${attempt}.json"

  mkdir -p "${RUNS_DIR}"
  python3 - "$run_path" "$fixture_id" "$question_id" "$arm" "$timestamp" \
    "$question_text" "$question_category" "$result_text" "$prompt_tokens" \
    "$completion_tokens" "$tool_calls" "$wall_clock_ms" "$status" "$error_message" \
    "$question_keywords_json" "$project_id" "$cost" "$FIXTURE_PROJECT_NAME" \
    "$FIXTURE_SOURCE_ARCHIVE" "$attempt" "$total_tokens" "$LLM_PROVIDER" <<'PY'
import json
import sys

(
    run_path,
    fixture_id,
    question_id,
    arm,
    timestamp,
    question,
    category,
    result_text,
    prompt_tokens,
    completion_tokens,
    tool_calls,
    wall_clock_ms,
    status,
    error_message,
    keywords_json,
    project_id,
    cost_usd,
    project_name,
    source_archive,
    attempt,
    total_tokens,
    provider,
    ) = sys.argv[1:23]

payload = {
    "run_id": f"{fixture_id}-{question_id}-{timestamp}",
    "fixture_id": fixture_id,
    "question_id": question_id,
    "arm": arm,
    "timestamp": timestamp,
    "provider": provider,
    "wall_clock_ms": int(wall_clock_ms or 0),
    "prompt_tokens": int(prompt_tokens or 0),
    "completion_tokens": int(completion_tokens or 0),
    "total_tokens": int(total_tokens or 0),
    "tool_calls": int(tool_calls or 0),
    "status": status,
    "project_id": project_id,
    "project_name": project_name,
    "source_archive": source_archive,
    "attempt": int(attempt),
    "question_category": category,
    "question": question,
    "result": result_text,
    "error_message": error_message,
    "reference_answer_keywords": json.loads(keywords_json or "[]"),
    "cost_usd": float(cost_usd or 0),
}
with open(run_path, "w", encoding="utf-8") as fp:
    json.dump(payload, fp, ensure_ascii=False, indent=2, sort_keys=True)
PY

  printf '%s\n' "${run_path}"
  return 0
}

main() {
  if [[ -z "$FIXTURES_FILE" ]]; then
    echo "AGENT_EVAL_FIXTURES_FILE 未设置；评估样例必须从仓库外提供" >&2
    exit 1
  fi
  if [[ "${1-}" == "--help" || "${1-}" == "-h" ]]; then
    usage
    exit 0
  fi

  if [[ $# -ne 3 ]]; then
    usage
    exit 1
  fi

  if [[ ! -f "${FIXTURES_FILE}" ]]; then
    echo "fixtures 文件不存在: ${FIXTURES_FILE}"
    exit 1
  fi

  local fixture_id=$1
  local question_id=$2
  local arm=$3
  local -a run_paths=()
  local run_index
  local attempt=0
  local run_path
  local i

  load_fixture_question "${fixture_id}" "${question_id}"

  for ((run_index = 1; run_index <= RUNS; run_index++)); do
    attempt=0
    while true; do
      if run_path=$(run_once "${run_index}" "${fixture_id}" "${question_id}" "${arm}" "${attempt}"); then
        run_paths+=("${run_path}")
        break
      fi

      if (( attempt >= RETRY_LIMIT )); then
        echo "run ${run_index} 失败，已重试 ${RETRY_LIMIT} 次"
        exit 1
      fi
      attempt=$((attempt + 1))
      echo "run ${run_index} 失败，重试 ${attempt}/${RETRY_LIMIT}"
    done
  done

  for ((i = 0; i < ${#run_paths[@]}; i++)); do
    echo "${run_paths[i]}"
  done
}

main "$@"
