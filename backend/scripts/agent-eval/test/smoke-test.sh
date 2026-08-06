#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
AGENT_EVAL_DIR=$(cd "${SCRIPT_DIR}/.." && pwd)

temp_dir=$(mktemp -d)
trap 'rm -rf "${temp_dir}"' EXIT

export AGENT_EVAL_MOCK=1
export AGENT_EVAL_RUNS_DIR="${temp_dir}/runs"
export RUNS=1

BASELINE=baseline
FEATURE=with-feature-x
FIXTURE=gin-v1.10.0
QUESTION=gin-onboarding-01

baseline_run=$(bash "${AGENT_EVAL_DIR}/run.sh" "${FIXTURE}" "${QUESTION}" "${BASELINE}")
feature_run=$(bash "${AGENT_EVAL_DIR}/run.sh" "${FIXTURE}" "${QUESTION}" "${FEATURE}")

if [[ -z "${baseline_run}" || -z "${feature_run}" ]]; then
  echo "Smoke test failed: missing run output"
  exit 1
fi

python3 "${AGENT_EVAL_DIR}/compare.py" \
  --arm-a "${BASELINE}" \
  --arm-b "${FEATURE}" \
  --baseline "${baseline_run}" \
  --feature "${feature_run}"

echo "smoke test passed"
