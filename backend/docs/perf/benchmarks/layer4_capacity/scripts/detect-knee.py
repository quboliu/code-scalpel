#!/usr/bin/env python3
"""
detect-knee.py — Sliding-window 2nd-order knee detector for capacity test time series.

Algorithm (v2 design §3.3):
    1. Sliding window mean over `window_minutes`.
    2. 2nd-order difference: |mean[i+1] - mean[i]| > threshold * mean[i].
    3. Confirmation: the spike must persist for `confirm_windows` consecutive windows.
    4. Knee value: independent variable at first confirmed spike.

Input CSV must have a header row. Required columns:
    - timestamp_s   (Unix seconds, monotonic)
    - <primary>     (column whose name == --primary-col)
Optional column:
    - independent_var  (e.g. arrival_rate / project_count). If absent, returns timestamp.

Usage:
    python3 detect-knee.py \\
        --input run.csv \\
        --primary-col pending_jobs \\
        --window-minutes 5 \\
        --threshold 0.30 \\
        --confirm-windows 2

    # criteria.json overrides defaults if --criteria-file passed
    python3 detect-knee.py --input run.csv --primary-col pending_jobs \\
        --criteria-file ../config/criteria.json

Only stdlib (csv / argparse / json / statistics / sys).
"""
from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
from dataclasses import dataclass


@dataclass
class Window:
    start_ts: float
    end_ts: float
    mean: float
    primary_at_end: float
    indep_at_end: str


def load_criteria(path: str | None) -> dict:
    if not path:
        return {}
    try:
        with open(path) as f:
            data = json.load(f)
        return data.get("knee_detection", {}) or {}
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print(f"[warn] failed to load criteria file {path}: {e}", file=sys.stderr)
        return {}


def build_windows(rows: list[dict], window_seconds: float, primary_col: str,
                  indep_col: str | None) -> list[Window]:
    """Group consecutive rows into non-overlapping windows of length window_seconds."""
    if not rows:
        return []
    windows: list[Window] = []
    bucket: list[dict] = []
    bucket_start = float(rows[0]["timestamp_s"])
    for row in rows:
        ts = float(row["timestamp_s"])
        if ts - bucket_start >= window_seconds and bucket:
            primary_vals = [float(r[primary_col]) for r in bucket]
            indep_val = bucket[-1].get(indep_col, "") if indep_col else ""
            windows.append(Window(
                start_ts=bucket_start,
                end_ts=float(bucket[-1]["timestamp_s"]),
                mean=statistics.fmean(primary_vals),
                primary_at_end=primary_vals[-1],
                indep_at_end=indep_val,
            ))
            bucket = []
            bucket_start = ts
        bucket.append(row)
    if bucket:
        primary_vals = [float(r[primary_col]) for r in bucket]
        indep_val = bucket[-1].get(indep_col, "") if indep_col else ""
        windows.append(Window(
            start_ts=bucket_start,
            end_ts=float(bucket[-1]["timestamp_s"]),
            mean=statistics.fmean(primary_vals),
            primary_at_end=primary_vals[-1],
            indep_at_end=indep_val,
        ))
    return windows


def detect_knee(windows: list[Window], threshold_pct: float,
                confirm_windows: int) -> Window | None:
    """Return the first window where the spike is confirmed for `confirm_windows` consecutive windows."""
    if len(windows) < confirm_windows + 1:
        return None
    consecutive = 0
    for i in range(1, len(windows)):
        prev = windows[i - 1]
        cur = windows[i]
        if prev.mean <= 0:
            continue
        ratio = abs(cur.mean - prev.mean) / prev.mean
        if ratio > threshold_pct:
            consecutive += 1
            if consecutive >= confirm_windows:
                # the knee is the first spike window in the streak
                return windows[i - confirm_windows + 1]
        else:
            consecutive = 0
    return None


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--input", required=True, help="Path to CSV time series")
    p.add_argument("--primary-col", required=True, help="Column name of the primary criterion")
    p.add_argument("--indep-col", default=None, help="Optional independent variable column (else timestamp)")
    p.add_argument("--criteria-file", default=None, help="Optional criteria.json to read defaults from")
    p.add_argument("--window-minutes", type=float, default=None, help="Sliding window length (minutes)")
    p.add_argument("--threshold", type=float, default=None, help="2nd-order diff threshold (fraction, e.g. 0.30)")
    p.add_argument("--confirm-windows", type=int, default=None, help="Consecutive windows needed to confirm")
    args = p.parse_args(argv)

    crit = load_criteria(args.criteria_file)
    window_min = args.window_minutes if args.window_minutes is not None else crit.get("window_minutes", 5)
    threshold = args.threshold if args.threshold is not None else crit.get("second_diff_pct", 0.30)
    confirm = args.confirm_windows if args.confirm_windows is not None else crit.get("confirm_windows", 2)

    with open(args.input) as f:
        reader = csv.DictReader(f)
        rows = list(reader)
    if not rows:
        print("[error] input CSV is empty", file=sys.stderr)
        return 2
    if args.primary_col not in rows[0]:
        print(f"[error] column {args.primary_col!r} not found; have {list(rows[0])}", file=sys.stderr)
        return 2

    windows = build_windows(rows, window_min * 60, args.primary_col, args.indep_col)
    knee = detect_knee(windows, threshold, confirm)

    summary = {
        "input": args.input,
        "primary_col": args.primary_col,
        "indep_col": args.indep_col,
        "window_minutes": window_min,
        "threshold_pct": threshold,
        "confirm_windows": confirm,
        "total_windows": len(windows),
        "knee": None,
    }
    if knee is not None:
        summary["knee"] = {
            "window_start_ts": knee.start_ts,
            "window_end_ts": knee.end_ts,
            "primary_value_at_end": knee.primary_at_end,
            "indep_value_at_end": knee.indep_at_end,
            "window_mean": knee.mean,
        }
        print(json.dumps(summary, indent=2))
        return 0
    summary["note"] = "no knee detected; consider longer ramp or lower threshold"
    print(json.dumps(summary, indent=2))
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
