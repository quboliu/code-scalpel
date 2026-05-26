#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import math
import statistics
from pathlib import Path
from typing import Dict, List


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Compare two arms of agent eval run JSONs")
    parser.add_argument("runs", nargs="*", help="Run json files (optional when using --baseline/--feature)")
    parser.add_argument("--baseline", nargs="+", help="Run json files for baseline arm")
    parser.add_argument("--feature", nargs="+", help="Run json files for feature arm")
    parser.add_argument("--arm-a", default="baseline", help="Baseline arm label")
    parser.add_argument("--arm-b", default="with-feature-X", help="Feature arm label")
    return parser.parse_args()


def load_json(path: str) -> Dict:
    with open(path, "r", encoding="utf-8") as fp:
        return json.load(fp)


def _coerce_int(value) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def _coerce_float(value) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def extract_run_metric(run: Dict, metric: str) -> float:
    if metric == "tokens":
        total = run.get("total_tokens")
        if total in (None, ""):
            return _coerce_float(run.get("prompt_tokens", 0)) + _coerce_float(run.get("completion_tokens", 0))
        return _coerce_float(total)
    if metric == "wall_clock":
        return _coerce_float(run.get("wall_clock_ms", 0)) / 1000.0
    if metric == "tool_calls":
        return _coerce_float(run.get("tool_calls", 0))
    return 0.0


def keyword_hit_rate(run: Dict) -> float:
    answer = (run.get("result") or "").lower()
    keywords = run.get("reference_answer_keywords") or []
    if not isinstance(keywords, list):
        return 0.0

    total = 0
    hit = 0
    for keyword in keywords:
        if not isinstance(keyword, str):
            continue
        token = keyword.strip().lower()
        if not token:
            continue
        total += 1
        if token in answer:
            hit += 1

    if total == 0:
        return 0.0
    return hit / total


def summarize_runs(runs: List[Dict]) -> Dict:
    metrics = {}
    for metric in ("tokens", "wall_clock", "tool_calls"):
        values = [extract_run_metric(run, metric) for run in runs]
        if values:
            metrics[metric] = {
                "median": statistics.median(values),
                "p95": percentile_95(values),
            }
        else:
            metrics[metric] = {"median": None, "p95": None}

    rates = [keyword_hit_rate(run) for run in runs]
    keyword_rate = sum(rates) / len(rates) if rates else 0.0

    return {
        "count": len(runs),
        "metrics": metrics,
        "keyword_hit_rate": keyword_rate,
    }


def percentile_95(values: List[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    n = len(ordered)
    if n == 1:
        return ordered[0]

    pos = 0.95 * (n - 1)
    lo = math.floor(pos)
    hi = math.ceil(pos)
    frac = pos - lo
    if hi >= n:
        return ordered[-1]
    return ordered[lo] * (1 - frac) + ordered[hi] * frac


def split_by_arm_from_filenames(files: List[str], arm_a: str, arm_b: str):
    a = []
    b = []
    for path in files:
        stem = Path(path).name
        if f"-{arm_a}-" in stem:
            a.append(path)
        elif f"-{arm_b}-" in stem:
            b.append(path)
    return a, b


def load_group(paths: List[str]) -> List[Dict]:
    records = []
    for path in paths:
        records.append(load_json(path))
    return records


def pretty_num(value):
    if value is None:
        return "N/A"
    if isinstance(value, float):
        if value.is_integer():
            return f"{int(value)}"
        return f"{value:.4f}"
    if isinstance(value, int):
        return str(value)
    return str(value)


def diff_ratio(base: float | None, feat: float | None) -> str:
    if base is None or feat is None:
        return "N/A"
    if base == 0:
        return "N/A"
    delta = ((feat - base) / base) * 100.0
    return f"{delta:+.2f}%"


def main() -> int:
    args = parse_args()

    if args.baseline is not None or args.feature is not None:
        if args.baseline is None or args.feature is None:
            raise SystemExit("必须同时提供 --baseline 与 --feature，或让脚本按文件名按 arm 分组")
        baseline_files = args.baseline
        feature_files = args.feature
    else:
        baseline_files, feature_files = split_by_arm_from_filenames(args.runs, args.arm_a, args.arm_b)
        if not baseline_files or not feature_files:
            raise SystemExit("未能从文件名识别两组 runs，请使用 --baseline/--feature 显式传入")

    baseline_runs = load_group(baseline_files)
    feature_runs = load_group(feature_files)
    base_sum = summarize_runs(baseline_runs)
    feat_sum = summarize_runs(feature_runs)

    print("# Agent Eval A/B Compare")
    print(f"- baseline arm: `{args.arm_a}`")
    print(f"- feature arm: `{args.arm_b}`")
    print(f"- baseline run count: `{base_sum['count']}`")
    print(f"- feature run count: `{feat_sum['count']}`")

    print("\n## 指标摘要")
    print("| 指标 | baseline 中位数 | baseline p95 | feature 中位数 | feature p95 | 变化 |")
    print("| --- | ---: | ---: | ---: | ---: | ---: |")

    for metric in ("tokens", "wall_clock", "tool_calls"):
        m_base = base_sum["metrics"][metric]
        m_feat = feat_sum["metrics"][metric]
        delta = diff_ratio(m_base["median"], m_feat["median"])
        print(
            f"| {metric} | {pretty_num(m_base['median'])} | {pretty_num(m_base['p95'])} | "
            f"{pretty_num(m_feat['median'])} | {pretty_num(m_feat['p95'])} | {delta} |"
        )

    print("\n## 粗判准确率（关键词命中率）")
    base_rate = base_sum["keyword_hit_rate"]
    feat_rate = feat_sum["keyword_hit_rate"]
    rate_delta = "N/A"
    if base_rate > 0:
        rate_delta = f"{((feat_rate - base_rate) / base_rate) * 100.0:+.2f}%"
    print(
        f"- baseline: {base_rate:.2%}\n"
        f"- feature: {feat_rate:.2%}\n"
        f"- diff: {rate_delta}"
    )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
