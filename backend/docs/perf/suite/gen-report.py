#!/usr/bin/env python3
"""gen-report.py — 汇总 env.json + metrics.json + scenarios.json → 一份完整 perf 报告（md + json）。

报告章节（照 03-design.md §6）：
  1. 摘要：本机容量结论（最大项目数 / 各语言 C_max / 关键 SLO）
  2. 环境指纹：硬件 + 软件
  3. 部署拓扑：perf 栈服务/端口/资源限制
  4. 各场景结果：A/B/C/load/bench 逐场景
  5. 综合性能指标：延迟 / 吞吐 / 队列 / 写槽 / S3 / 主机 CPU 内存
  6. 瓶颈定位
  7. 单机限制声明

仅用标准库。容忍缺失输入：缺的章节显式标注"未采集/不适用"，不编造数据。

用法：
  gen-report.py --env env.json --metrics metrics.json --scenarios scenarios.json \
                --out-md report.md --out-json report.json
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import datetime, timezone


def load_json(path: str | None) -> dict:
    if not path:
        return {}
    try:
        with open(path) as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print(f"[gen-report] warn: cannot load {path}: {e}", file=sys.stderr)
        return {}


def human_bytes(n) -> str:
    try:
        n = float(n)
    except (TypeError, ValueError):
        return "unknown"
    for unit in ("B", "KiB", "MiB", "GiB", "TiB"):
        if abs(n) < 1024.0:
            return f"{n:.1f} {unit}"
        n /= 1024.0
    return f"{n:.1f} PiB"


def series_stats(metric: dict) -> dict:
    """从单指标 query_range 结果聚合 min/max/last/samples（跨所有 series 合并）。"""
    out = {"samples_n": metric.get("samples_n", 0), "min": None, "max": None,
           "last": None, "status": metric.get("status", "unknown"), "series_n": 0}
    series = metric.get("series", []) or []
    out["series_n"] = len(series)
    vals = []
    last_pair = None
    for s in series:
        for ts, v in s.get("values", []) or []:
            try:
                fv = float(v)
            except (TypeError, ValueError):
                continue
            # histogram_quantile 在桶数据不足时返回 NaN/Inf；剔除以免污染 min/max/last。
            if math.isnan(fv) or math.isinf(fv):
                continue
            vals.append(fv)
            if last_pair is None or float(ts) >= last_pair[0]:
                last_pair = (float(ts), fv)
    if vals:
        out["min"] = min(vals)
        out["max"] = max(vals)
        out["last"] = last_pair[1] if last_pair else None
    return out


def md_table(headers: list[str], rows: list[list[str]]) -> str:
    if not rows:
        return "_（无数据）_\n"
    line = "| " + " | ".join(headers) + " |\n"
    line += "| " + " | ".join("---" for _ in headers) + " |\n"
    for r in rows:
        line += "| " + " | ".join(str(c) for c in r) + " |\n"
    return line


def build_report(env: dict, metrics: dict, scenarios: dict) -> tuple[str, dict]:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    hw = env.get("hardware", {})
    sw = env.get("software", {})
    topo = env.get("topology", {})
    scen_list = scenarios.get("scenarios", []) or []
    analysis = scenarios.get("analysis", {}) or {}

    # ---- 综合指标聚合 ----
    m = metrics.get("metrics", {}) or {}
    agg = {k: series_stats(v) for k, v in m.items()}

    # ---- 机读 JSON ----
    report_json = {
        "generated_at": now,
        "run_args": scenarios.get("args", {}),
        "environment": env,
        "scenarios": scen_list,
        "analysis": analysis,
        "metrics_window": metrics.get("window", {}),
        "metrics_connectivity": metrics.get("connectivity", {}),
        "metrics_aggregates": agg,
        "docker_stats_snapshot": metrics.get("docker_stats_snapshot", []),
    }

    # ---- Markdown ----
    md = []
    md.append(f"# Code Scalpel 单机性能 / 容量报告\n")
    md.append(f"> 生成时间：{now}　|　运行模式：{scenarios.get('mode', 'smoke/manual')}　|　ADR 0017（手动一键，CI 推迟）\n")

    # 1. 摘要
    md.append("## 1. 摘要\n")
    summary_rows = []
    summary_rows.append(["最大项目数（剧本 A 拐点）", str(analysis.get("max_projects", "未跑/未达拐点"))])
    summary_rows.append(["C_max go（剧本 B 拐点）", str(analysis.get("c_max_go", "未跑/未达拐点"))])
    summary_rows.append(["C_max java", str(analysis.get("c_max_java", "未跑"))])
    summary_rows.append(["C_max rust", str(analysis.get("c_max_rust", "未跑"))])
    summary_rows.append(["Layer2 SLO", str(analysis.get("slo_verdict", "未判定"))])
    md.append(md_table(["指标", "本机结果"], summary_rows))
    passed = sum(1 for s in scen_list if s.get("status") == "pass")
    md.append(f"\n场景执行：共 {len(scen_list)} 个，pass {passed}，"
              f"其余见第 4 节。**注意：smoke run 不代表完整容量基线**（完整基线须机器空闲时跑，见第 7 节）。\n")

    # 2. 环境指纹
    md.append("## 2. 环境指纹\n")
    md.append("### 2.1 硬件\n")
    disk = hw.get("disk_root_bytes", {})
    md.append(md_table(["项", "值"], [
        ["CPU 型号", hw.get("cpu_model", "unknown")],
        ["逻辑核数", hw.get("nproc", "unknown")],
        ["架构", hw.get("arch", "unknown")],
        ["内存", human_bytes(hw.get("mem_bytes"))],
        ["根分区总量", human_bytes(disk.get("total"))],
        ["根分区可用", human_bytes(disk.get("avail"))],
        ["loadavg(1/5/15)", hw.get("loadavg_1_5_15", "unknown")],
    ]))
    md.append("### 2.2 软件\n")
    imgs = sw.get("perf_stack_images", []) or []
    md.append(md_table(["项", "值"], [
        ["内核", sw.get("kernel", "unknown")],
        ["uname", sw.get("uname", "unknown")],
        ["Go", sw.get("go", "unknown")],
        ["Docker", sw.get("docker", "unknown")],
        ["Compose", sw.get("compose", "unknown")],
        ["SUT git HEAD", sw.get("git_head", "unknown")],
        ["SUT git 分支", sw.get("git_branch", "unknown")],
    ]))
    if imgs:
        md.append("\nperf 栈镜像：\n")
        md.append(md_table(["service", "repository", "tag"],
                           [[i.get("service", "?"), i.get("repository", "?"), i.get("tag", "?")] for i in imgs]))

    # 3. 部署拓扑
    md.append("## 3. 部署拓扑（隔离 perf 栈 cs-perf）\n")
    svcs = topo.get("services", []) or []
    md.append(md_table(["service", "image", "host:container 端口", "CPU 限", "内存限", "数据盘"],
                       [[s.get("name", "?"), s.get("image") or "(build)",
                         ", ".join(s.get("ports", []) or []) or "-",
                         s.get("cpu_limit") or "-", s.get("mem_limit") or "-",
                         ", ".join(s.get("tmpfs", []) or []) or "持久盘"] for s in svcs]))
    md.append("\n```\n"
              "  k6 (host) ──HTTP──> perf-server:28080 ──> postgres:25432\n"
              "                              │             neo4j:27687\n"
              "                              │             minio:29000\n"
              "                              └─job─> redis:26379 ─> perf-worker (analyze)\n"
              "                                                         │\n"
              "  perf-prometheus:29090 <──scrape── server:8080 + worker:9091\n"
              "```\n")

    # 4. 各场景结果
    md.append("## 4. 各场景结果\n")
    md.append(md_table(["场景", "状态", "耗时(s)", "拐点/结论", "摘要"],
                       [[s.get("name", "?"), s.get("status", "?"), s.get("duration_s", "-"),
                         str(s.get("knee", "-")), (s.get("summary", "") or "").replace("\n", " ")[:120]]
                        for s in scen_list]) if scen_list else "_（未运行任何场景）_\n")

    # 5. 综合性能指标
    md.append("## 5. 综合性能指标\n")
    win = metrics.get("window", {})
    if win:
        md.append(f"_指标时间窗：{win.get('start')} → {win.get('end')}（step {win.get('step')}s），"
                  f"源 perf-prometheus_\n\n")
    label_map = {
        "worker_job_queue_depth": "worker 队列深度",
        "worker_pool_busy": "忙碌 worker 数",
        "graph_write_wait_p95_seconds": "图写槽等待 p95 (s)",
        "graph_write_slots_held": "持有写槽数",
        "storage_s3_operation_p95_seconds": "S3 操作 p95 (s)",
    }
    def dash(v):
        return "-" if v is None else (f"{v:g}" if isinstance(v, float) else v)
    rows = []
    for key, label in label_map.items():
        st = agg.get(key, {})
        rows.append([label, dash(st.get("min")), dash(st.get("max")), dash(st.get("last")),
                     st.get("samples_n", 0), st.get("status", "-")])
    md.append(md_table(["指标", "min", "max", "last", "样本数", "查询状态"], rows))
    stats = metrics.get("docker_stats_snapshot", []) or []
    if stats:
        md.append("\n容器资源快照（docker stats，无 node_exporter 时的主机侧采样）：\n")
        md.append(md_table(["容器", "CPU%", "内存", "内存%"],
                           [[s.get("name", "?"), s.get("cpu_pct", "-"),
                             s.get("mem", "-"), s.get("mem_pct", "-")] for s in stats]))

    # 6. 瓶颈定位
    md.append("## 6. 瓶颈定位\n")
    bottleneck = analysis.get("bottleneck")
    if bottleneck:
        md.append(f"{bottleneck}\n")
    else:
        # 启发式：看哪个指标 max 显著
        hints = []
        q = agg.get("worker_job_queue_depth", {}).get("max")
        w = agg.get("graph_write_wait_p95_seconds", {}).get("max")
        if q is not None and q and q > 0:
            hints.append(f"worker 队列峰值 {q:g}（队列堆积说明 worker/分析吞吐受限）")
        if w is not None and w and w > 0:
            hints.append(f"图写槽等待 p95 峰值 {w:g}s（neo4j 写串行化竞争）")
        md.append(("；".join(hints) + "。\n") if hints
                  else "_本次（smoke）负载过小，未观察到明显饱和点；完整基线下再定位。_\n")

    # 7. 单机限制声明
    md.append("## 7. 单机限制声明\n")
    md.append(
        f"本报告所有容量绝对数 **仅对本机硬件指纹有效**（{hw.get('cpu_model','?')} / "
        f"{hw.get('nproc','?')} 核 / {human_bytes(hw.get('mem_bytes'))} 内存 / {hw.get('arch','?')}），"
        "**不是生产容量**。本机为 dev + CI runner + 主栈三合一，perf 栈虽端口/数据隔离，"
        "但 CPU/内存/磁盘 IO 与宿主其他负载共享——干净绝对数须在机器空闲时段跑完整基线（剧本 A 全量 / B 各语言 / "
        "可选 soak D）方可采信。smoke run 仅证明一键管道连通，不产出可采信容量数。\n")

    return "".join(md), report_json


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--env")
    ap.add_argument("--metrics")
    ap.add_argument("--scenarios")
    ap.add_argument("--out-md", required=True)
    ap.add_argument("--out-json", required=True)
    args = ap.parse_args()

    env = load_json(args.env)
    metrics = load_json(args.metrics)
    scenarios = load_json(args.scenarios)

    md, report_json = build_report(env, metrics, scenarios)
    with open(args.out_md, "w") as f:
        f.write(md)
    with open(args.out_json, "w") as f:
        json.dump(report_json, f, ensure_ascii=False, indent=2)
    print(f"[gen-report] wrote {args.out_md}", file=sys.stderr)
    print(f"[gen-report] wrote {args.out_json}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
