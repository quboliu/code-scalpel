#!/usr/bin/env bash
set -euo pipefail

TASK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${TASK_DIR}/../../.." && pwd)"
INSTALL_ENV="${TASK_DIR}/metrics/install.env"

if [[ ! -f "${INSTALL_ENV}" ]]; then
  echo "missing ${INSTALL_ENV}; run ./install.sh first" >&2
  exit 1
fi

# shellcheck disable=SC1090
source "${INSTALL_ENV}"
export JAVA_HOME
export PATH="${JAVA_HOME}/bin:${PATH}"

JOERN_BIN="${JOERN_DIR}/joern"
JOERN_EXPORT_BIN="${JOERN_DIR}/joern-export"
JAVASRC2CPG_BIN="${JOERN_DIR}/javasrc2cpg"
RUST2CPG_BIN="${JOERN_DIR}/rust2cpg"
C2CPG_BIN="${JOERN_DIR}/c2cpg.sh"

FIXTURES_DIR="${TASK_DIR}/fixtures"
WORK_DIR="${TASK_DIR}/work"
CPG_DIR="${WORK_DIR}/cpg"
EXPORT_DIR="${WORK_DIR}/neo4jcsv"
METRICS_DIR="${TASK_DIR}/metrics"
STATS_DIR="${TASK_DIR}/stats"
LOG_DIR="${TASK_DIR}/logs"

mkdir -p "${FIXTURES_DIR}" "${CPG_DIR}" "${EXPORT_DIR}" "${METRICS_DIR}" "${STATS_DIR}" "${LOG_DIR}"

record_command() {
  local command="$1"
  local purpose="$2"
  local result="$3"
  local file="${TASK_DIR}/commands.md"
  if [[ ! -f "${file}" ]]; then
    {
      echo "# commands"
      echo
      echo "| 序号 | 命令/工具 | 用途说明 | 执行结果 |"
      echo "| --- | --- | --- | --- |"
    } >"${file}"
  fi
  local next
  next="$(awk -F'|' '/^\\| [0-9]+ / { n=$2 + 0 } END { print n + 1 }' "${file}")"
  printf '| %s | `%s` | %s | %s |\n' "${next}" "${command//|/\\|}" "${purpose//|/\\|}" "${result//|/\\|}" >>"${file}"
}

prepare_fixtures() {
  local spring_zip="${REPO_ROOT}/internal/bootstrap/assets/spring-core-6.2.0.zip"
  local tokio_zip="${REPO_ROOT}/internal/bootstrap/assets/tokio-1.41.0.zip"

  if [[ ! -d "${FIXTURES_DIR}/spring-core-6.2.0" ]]; then
    unzip -q "${spring_zip}" -d "${FIXTURES_DIR}"
  fi
  if [[ ! -d "${FIXTURES_DIR}/tokio-tokio-1.41.0" ]]; then
    unzip -q "${tokio_zip}" -d "${FIXTURES_DIR}"
  fi

  local cpp_dir="${FIXTURES_DIR}/cpp-mini"
  mkdir -p "${cpp_dir}/include" "${cpp_dir}/src"
  cat >"${cpp_dir}/include/widget.hpp" <<'CPP'
#pragma once

#include <string>
#include <vector>

namespace bench {

class Named {
public:
  virtual ~Named() = default;
  virtual std::string name() const = 0;
};

class Widget final : public Named {
public:
  explicit Widget(std::string name);
  std::string name() const override;
  void add(int value);
  int total() const;

private:
  std::string name_;
  std::vector<int> values_;
};

} // namespace bench
CPP
  cat >"${cpp_dir}/src/widget.cpp" <<'CPP'
#include "widget.hpp"

#include <numeric>

namespace bench {

Widget::Widget(std::string name) : name_(std::move(name)) {}

std::string Widget::name() const {
  return name_;
}

void Widget::add(int value) {
  values_.push_back(value);
}

int Widget::total() const {
  return std::accumulate(values_.begin(), values_.end(), 0);
}

} // namespace bench
CPP
  cat >"${cpp_dir}/src/main.cpp" <<'CPP'
#include "widget.hpp"

#include <iostream>

int main() {
  bench::Widget widget("demo");
  widget.add(1);
  widget.add(2);
  std::cout << widget.name() << ":" << widget.total() << "\n";
  return widget.total() == 3 ? 0 : 1;
}
CPP
}

run_timed() {
  local name="$1"
  local log="$2"
  shift 2
  local metrics="${METRICS_DIR}/${name}.time"
  local status=0
  local start_ns end_ns elapsed_seconds clk_tck max_rss_kb max_cpu_ticks cpu_seconds cpu_percent
  clk_tck="$(getconf CLK_TCK)"
  max_rss_kb=0
  max_cpu_ticks=0
  start_ns="$(date +%s%N)"
  "$@" >"${log}" 2>&1 &
  local root_pid=$!
  while kill -0 "${root_pid}" 2>/dev/null; do
    local pids rss_sum cpu_ticks_sum pid
    pids="$(collect_pids "${root_pid}")"
    rss_sum=0
    cpu_ticks_sum=0
    for pid in ${pids}; do
      if [[ -r "/proc/${pid}/status" ]]; then
        local rss
        rss="$(awk '/^VmRSS:/ { print $2 }' "/proc/${pid}/status" 2>/dev/null || true)"
        rss_sum=$((rss_sum + ${rss:-0}))
      fi
      if [[ -r "/proc/${pid}/stat" ]]; then
        local stat rest utime stime
        stat="$(cat "/proc/${pid}/stat" 2>/dev/null || true)"
        if [[ -z "${stat}" ]]; then
          continue
        fi
        rest="${stat##*) }"
        # shellcheck disable=SC2086
        set -- ${rest}
        utime="${12:-0}"
        stime="${13:-0}"
        cpu_ticks_sum=$((cpu_ticks_sum + utime + stime))
      fi
    done
    if (( rss_sum > max_rss_kb )); then
      max_rss_kb="${rss_sum}"
    fi
    if (( cpu_ticks_sum > max_cpu_ticks )); then
      max_cpu_ticks="${cpu_ticks_sum}"
    fi
    sleep 0.2
  done
  wait "${root_pid}" || status=$?
  end_ns="$(date +%s%N)"
  elapsed_seconds="$(awk -v s="${start_ns}" -v e="${end_ns}" 'BEGIN { printf "%.3f", (e - s) / 1000000000 }')"
  cpu_seconds="$(awk -v t="${max_cpu_ticks}" -v hz="${clk_tck}" 'BEGIN { printf "%.3f", t / hz }')"
  cpu_percent="$(awk -v c="${cpu_seconds}" -v e="${elapsed_seconds}" 'BEGIN { if (e > 0) printf "%.1f%%", (c / e) * 100; else printf "0.0%" }')"
  {
    echo "elapsed_seconds=${elapsed_seconds}"
    echo "cpu_seconds_sampled=${cpu_seconds}"
    echo "cpu_percent_sampled=${cpu_percent}"
    echo "max_rss_kb_sampled=${max_rss_kb}"
  } >"${metrics}"
  echo "exit_code=${status}" >>"${metrics}"
  return "${status}"
}

collect_pids() {
  local pid="$1"
  echo "${pid}"
  local child
  for child in $(pgrep -P "${pid}" 2>/dev/null || true); do
    collect_pids "${child}"
  done
}

csv_record_count() {
  python3 - "$1" <<'PY'
import csv
import sys

with open(sys.argv[1], newline="") as handle:
    print(sum(1 for _ in csv.reader(handle)))
PY
}

csv_stats() {
  local name="$1"
  local out_dir="${EXPORT_DIR}/${name}"
  local node_stats="${STATS_DIR}/${name}-node-types.tsv"
  local edge_stats="${STATS_DIR}/${name}-edge-types.tsv"
  local csv_stats_file="${STATS_DIR}/${name}-csv-summary.env"

  : >"${node_stats}"
  : >"${edge_stats}"

  local node_files=0
  local edge_files=0
  local node_rows=0
  local edge_rows=0
  local csv_bytes=0

  shopt -s nullglob
  for f in "${out_dir}"/nodes_*_data.csv; do
    local base type rows
    base="$(basename "${f}")"
    type="${base#nodes_}"
    type="${type%_data.csv}"
    rows="$(csv_record_count "${f}")"
    printf '%s\t%s\n' "${type}" "${rows}" >>"${node_stats}"
    node_files=$((node_files + 1))
    node_rows=$((node_rows + rows))
  done
  for f in "${out_dir}"/edges_*_data.csv; do
    local base type rows
    base="$(basename "${f}")"
    type="${base#edges_}"
    type="${type%_data.csv}"
    rows="$(csv_record_count "${f}")"
    printf '%s\t%s\n' "${type}" "${rows}" >>"${edge_stats}"
    edge_files=$((edge_files + 1))
    edge_rows=$((edge_rows + rows))
  done
  shopt -u nullglob

  csv_bytes="$(find "${out_dir}" -type f -name '*.csv' -printf '%s\n' | awk '{ s += $1 } END { print s + 0 }')"

  sort -k2,2nr -k1,1 "${node_stats}" -o "${node_stats}"
  sort -k2,2nr -k1,1 "${edge_stats}" -o "${edge_stats}"

  {
    echo "node_files=${node_files}"
    echo "edge_files=${edge_files}"
    echo "node_rows=${node_rows}"
    echo "edge_rows=${edge_rows}"
    echo "csv_bytes=${csv_bytes}"
  } >"${csv_stats_file}"
}

analyze_and_export() {
  local name="$1"
  local src="$2"
  local frontend="$3"
  shift 3
  local extra_args=("$@")
  local cpg="${CPG_DIR}/${name}.bin.zip"
  local out_dir="${EXPORT_DIR}/${name}"

  rm -f "${cpg}"
  rm -rf "${out_dir}"

  local analyze_log="${LOG_DIR}/${name}-analyze.log"
  local export_log="${LOG_DIR}/${name}-export.log"

  local analyze_status=0
  run_timed "${name}-analyze" "${analyze_log}" "${frontend}" "${src}" --output "${cpg}" "${extra_args[@]}" || analyze_status=$?

  local cpg_bytes=0
  if [[ -f "${cpg}" ]]; then
    cpg_bytes="$(wc -c <"${cpg}")"
  fi
  echo "cpg_bytes=${cpg_bytes}" >>"${METRICS_DIR}/${name}-analyze.time"

  if [[ "${analyze_status}" -ne 0 || ! -f "${cpg}" ]]; then
    echo "export_skipped=1" >"${METRICS_DIR}/${name}-export.time"
    echo "node_files=0" >"${STATS_DIR}/${name}-csv-summary.env"
    echo "edge_files=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    echo "node_rows=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    echo "edge_rows=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    echo "csv_bytes=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    : >"${STATS_DIR}/${name}-node-types.tsv"
    : >"${STATS_DIR}/${name}-edge-types.tsv"
    return 0
  fi

  local export_status=0
  run_timed "${name}-export" "${export_log}" "${JOERN_EXPORT_BIN}" --repr=all --format=neo4jcsv --out "${out_dir}" "${cpg}" || export_status=$?
  if [[ "${export_status}" -ne 0 ]]; then
    rm -rf "${out_dir}"
    local fallback_log="${LOG_DIR}/${name}-export-cpg.log"
    local fallback_status=0
    run_timed "${name}-export-cpg" "${fallback_log}" "${JOERN_EXPORT_BIN}" --repr=cpg --format=neo4jcsv --out "${out_dir}" "${cpg}" || fallback_status=$?
    if [[ "${fallback_status}" -eq 0 ]]; then
      csv_stats "${name}"
      return 0
    fi
    echo "node_files=0" >"${STATS_DIR}/${name}-csv-summary.env"
    echo "edge_files=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    echo "node_rows=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    echo "edge_rows=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    echo "csv_bytes=0" >>"${STATS_DIR}/${name}-csv-summary.env"
    : >"${STATS_DIR}/${name}-node-types.tsv"
    : >"${STATS_DIR}/${name}-edge-types.tsv"
    return 0
  fi
  csv_stats "${name}"
}

prepare_fixtures
record_command "./bench.sh" "准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark" "running"

analyze_and_export "spring-core-6.2.0" "${FIXTURES_DIR}/spring-core-6.2.0" "${JAVASRC2CPG_BIN}" --jdk-path "${JAVA_HOME}"
analyze_and_export "tokio-1.41.0" "${FIXTURES_DIR}/tokio-tokio-1.41.0" "${RUST2CPG_BIN}"
analyze_and_export "cpp-mini" "${FIXTURES_DIR}/cpp-mini" "${C2CPG_BIN}" --include "${FIXTURES_DIR}/cpp-mini/include" --with-include-auto-discovery

record_command "./bench.sh" "准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark" "completed"
