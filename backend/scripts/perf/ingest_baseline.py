#!/usr/bin/env python3
"""
ingest_baseline.py - 把 bench-worker / bench-neo4j / k6 输出的 baseline JSON 入库到
benchmark_runs 表（W2 P0.4 schema），标 tags.baseline=true。

用法:
  python3 scripts/perf/ingest_baseline.py --runs runs/baseline-*.json --git-sha $(git rev-parse --short HEAD)

DB 连接:
  默认通过 docker exec 走 codescalpel-postgres 容器（避开 host 网络限制）。
  覆盖：--psql-cmd "psql -h localhost -U postgres ..."

设计参考: docs/engineering/perf/0002-api-loadtest.md §6 baseline 采集流程 step 4
"""

import argparse
import json
import shlex
import subprocess
import sys
from datetime import datetime
from pathlib import Path


def insert_row(psql_cmd: str, row: dict) -> None:
    """通过 psql exec 单行 INSERT。row keys 必须含 tool/scenario/git_sha/tags/metrics/started_at/ended_at。"""
    # 安全做法：用 stdin + psql -c 防 SQL 注入；JSONB 用 single-quote escape
    sql = """
INSERT INTO benchmark_runs (tool, scenario, git_sha, tags, metrics, started_at, ended_at)
VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7);
"""
    # psql -c 不支持 $1...$N param binding；改用 -v + 拼接（CAUTION：仅给可信本机数据使用）
    # 这里我们用 stdin 传 SQL，并把 JSONB 用单引号 + escape '
    def quote(s):
        return "'" + str(s).replace("'", "''") + "'"

    tags_json = quote(json.dumps(row["tags"]))
    metrics_json = quote(json.dumps(row["metrics"]))
    sql_inline = f"""
INSERT INTO benchmark_runs (tool, scenario, git_sha, tags, metrics, started_at, ended_at)
VALUES (
  {quote(row['tool'])},
  {quote(row['scenario'])},
  {quote(row['git_sha'])},
  {tags_json}::jsonb,
  {metrics_json}::jsonb,
  {quote(row['started_at'])},
  {quote(row['ended_at'])}
);
"""
    cmd = shlex.split(psql_cmd) + ["-c", sql_inline]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"INSERT failed for {row['tool']}/{row['scenario']}: {result.stderr}", file=sys.stderr)
        raise SystemExit(1)
    print(f"  ✓ inserted: {row['tool']}/{row['scenario']} ({row['started_at']})")


def parse_bench_worker(data: dict) -> dict:
    return {
        "tool": data["tool"],
        "scenario": data["scenario"],
        "tags": {"baseline": "true", "fixture": data.get("fixture", "").split("/")[-1]},
        "metrics": data.get("metrics", {}) | {
            "fingerprint_median_ms": data["fingerprint_median_ms"],
            "fingerprint_p95_ms": data["fingerprint_p95_ms"],
            "analyze_median_seconds": data["analyze_median_seconds"],
            "node_count": data.get("node_count"),
            "edge_count": data.get("edge_count"),
        },
        "started_at": data["started_at"],
        "ended_at": data["ended_at"],
    }


def parse_bench_neo4j(data: dict) -> dict:
    return {
        "tool": data["tool"],
        "scenario": data["scenario"],
        "tags": {"baseline": "true", "project_id": data["project_id"]},
        "metrics": {
            "median_ms": data["median_ms"],
            "p95_ms": data["p95_ms"],
            "queries": {q["id"]: {"median_ms": q["median_ms"], "p95_ms": q["p95_ms"]} for q in data["queries"]},
        },
        "started_at": data["started_at"],
        "ended_at": data["ended_at"],
    }


def parse_k6(path: Path) -> dict:
    """k6 --out=json 是 NDJSON：每行一个 metric 点。摘要在最后行。"""
    # 简化：扫 NDJSON 累计 http_req_duration trend，算 median + p95
    durations = []
    started_at = None
    ended_at = None
    with open(path) as f:
        for line in f:
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            if entry.get("type") == "Point" and entry.get("metric") == "http_req_duration":
                durations.append(entry["data"]["value"])
                ts = entry["data"]["time"]
                started_at = started_at or ts
                ended_at = ts
    if not durations:
        return None
    durations.sort()
    n = len(durations)
    return {
        "tool": "k6",
        "scenario": "project-crud",
        "tags": {"baseline": "true", "profile": "smoke"},
        "metrics": {
            "iterations": n,
            "median_ms": durations[n // 2],
            "p95_ms": durations[int(n * 0.95)],
            "p99_ms": durations[int(n * 0.99)],
            "min_ms": durations[0],
            "max_ms": durations[-1],
        },
        "started_at": started_at or datetime.utcnow().isoformat() + "Z",
        "ended_at": ended_at or datetime.utcnow().isoformat() + "Z",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", nargs="+", required=True, help="baseline JSON files")
    ap.add_argument("--git-sha", required=True, help="git commit sha")
    ap.add_argument("--psql-cmd", default="docker exec -i codescalpel-postgres psql -U postgres -d codescalpel",
                    help="psql command prefix")
    args = ap.parse_args()

    for path_str in args.runs:
        path = Path(path_str)
        if not path.exists():
            print(f"skip (not found): {path}")
            continue

        # 探测格式
        if "neo4j" in path.name.lower():
            with open(path) as f:
                data = json.load(f)
            row = parse_bench_neo4j(data)
        elif "worker" in path.name.lower():
            with open(path) as f:
                data = json.load(f)
            row = parse_bench_worker(data)
        elif "api" in path.name.lower() or "k6" in path.name.lower():
            row = parse_k6(path)
            if row is None:
                print(f"skip (no k6 datapoints): {path}")
                continue
        else:
            print(f"skip (unknown format): {path}")
            continue

        row["git_sha"] = args.git_sha
        insert_row(args.psql_cmd, row)


if __name__ == "__main__":
    main()
