# 0003 — Worker 吞吐量基准（含 P0.2 增量收益验证）

> 状态：设计稿（Draft）
> 版本：v1.1-p0.4-design-r1
> 关联：`0001-perf-benchmark-overview.md` §1.3、`v1.1-rd-guidance.md` P0.2

---

## 1. 背景

CS Worker 是整个产品的"分析引擎"，按语言切运行时（`LANGUAGE=go|java|rust`）：

- `pkg/worker/worker.go` 主 loop
- `pkg/analyzer/<lang>/` 各语言分析器
- 用户感知 = "上传 ZIP 到看见图谱"的端到端时长

v1.0 没有任何吞吐量基准；每次 release 凭"跑 demo 觉得没变慢"判断。v1.1 P0.2 引入 **fingerprint baseline + unchanged-skip**，必须有 benchmark 才能验证"零变化 → < 5 秒返回"的承诺。

---

## 2. Worker 关键路径分析

### 2.1 阶段拆解（Go Worker 为例，Java / Rust 同形）

参考 `pkg/worker/worker.go:226 processNextJob` 与 analyzer 实现：

```
[job 出队]
   ↓
[阶段 A] zip 下载 + 校验 + 解压（S3 / MinIO → local tmpfs）
   ↓
[阶段 B] sandbox 准备（chroot / cgroup / 工具链准备）
   ↓
[阶段 C] 静态分析（tree-sitter / 原生 toolchain → IR）
   ↓
[阶段 D] IR → proto 序列化
   ↓
[阶段 E] Neo4j 写入（分批 + graphWriteLimiter 限流）
   ↓
[阶段 F]（可选）embedding 生成（异步，不阻塞 job 完成）
   ↓
[阶段 G]（可选）insights 预构建（异步）
   ↓
[job 完成 → metric: codescalpel_worker_job_duration_seconds]
```

### 2.2 各阶段的瓶颈猜测（待 benchmark 实测）

| 阶段 | 主要耗时来源 | 调优空间 |
|---|---|---|
| A | 网络 + 磁盘 IO | 大文件项目（> 100 MB）需评估 streaming 解压 |
| B | sandbox 冷启动（seccomp / namespace setup）| 复用 sandbox（v1.1 范围外）|
| C | CPU 密集，按文件 fan-out 并行度决定 | Worker 内 goroutine pool 大小 |
| D | 取决于 IR 大小（节点数 × 边数）| protobuf marshal 已是 baseline |
| E | Neo4j 写入 latency × 批次数 × 限流配额 | 见 `0004` |
| F | embedding API 调用，需限速 | 异步不计入 job 时长 |
| G | 单次大查询 + 缓存写入 | 异步 |

**v1.1 P0.2 fingerprint 收益**：
- 二次分析（零变化）→ 跳 A 之后的所有阶段（仅 fingerprint 比对）
- 单文件变化 → 当前 P0.2 minimal 版仍走 UpdateFull（不做 partial），但下次跑 baseline 不退化

---

## 3. 标准 fixture 集

所有 fixture **必须 vendored 进仓库** `tests/fixtures/perf/`，commit lock 防漂移。

### 3.1 fixture 选型

| ID | 项目 | 语言 | 文件数 | LOC | 大小 | 来源 |
|---|---|---|---|---|---|---|
| `go-small` | gin-demo（CS 已用）| Go | ~ 200 | ~ 12k | ~ 3 MB | https://github.com/gin-gonic/examples |
| `go-medium` | gin v1.10 主仓 + 100 子项目 mock | Go | ~ 5000 | ~ 200k | ~ 50 MB | 内部组装 |
| `go-large` | 内部 kubernetes-fork 子集 | Go | ~ 30000 | ~ 2M | ~ 400 MB | 内部 mirror |
| `java-small` | spring-boot-demo | Java | ~ 300 | ~ 15k | ~ 5 MB | https://github.com/spring-projects/spring-boot |
| `java-medium` | spring-boot-demo + 多 module 扩展 | Java | ~ 5000 | ~ 180k | ~ 40 MB | 内部组装 |
| `rust-small` | actix-web examples | Rust | ~ 200 | ~ 10k | ~ 3 MB | https://github.com/actix/examples |

### 3.2 fixture 落盘组织

```
tests/fixtures/perf/
├── go-small/
│   ├── source.zip          # vendored，sha256 写在 manifest
│   ├── manifest.json       # { name, lang, sha256, file_count, loc, expected_node_count, expected_edge_count }
│   └── README.md
├── go-medium/...
├── go-large/...
└── ...
```

`manifest.json` 关键字段：

```json
{
  "id": "go-small",
  "language": "go",
  "file_count": 198,
  "loc": 11843,
  "size_bytes": 2987234,
  "sha256": "a1b2c3...",
  "expected_node_count": { "min": 800, "max": 1500 },
  "expected_edge_count": { "min": 1500, "max": 4000 },
  "slo_full_analyze_seconds": 30,
  "slo_skip_seconds": 5
}
```

`expected_node_count` 用来同时验证 **吞吐量** + **正确性**（分析丢边漏边会让基准失真）。

---

## 4. 关键指标

每次 worker bench 跑完，从 Prometheus + Postgres 抓取下面这组指标，写入 `benchmark_runs.metrics`：

### 4.1 端到端指标

| 指标 | 单位 | 来源 |
|---|---|---|
| `total_wall_clock_seconds` | s | runner 计算（job 入队到 status=done）|
| `total_node_count` | int | Neo4j `MATCH (n {project_id:$pid}) RETURN count(n)` |
| `total_edge_count` | int | Neo4j `MATCH ()-[r {project_id:$pid}]->() RETURN count(r)` |
| `loc_per_second` | float | LOC ÷ wall_clock |
| `files_per_second` | float | file_count ÷ wall_clock |

### 4.2 各阶段耗时分布（histogram quantile）

来源：`pkg/metrics/metrics.go` 已有 `codescalpel_analysis_stage_duration_seconds`：

| stage label | 含义 |
|---|---|
| `zip_download` | 阶段 A |
| `zip_extract` | 阶段 A.2 |
| `sandbox_prepare` | 阶段 B |
| `analyze` | 阶段 C |
| `ir_serialize` | 阶段 D |
| `neo4j_write` | 阶段 E |
| `embed_kickoff` | 阶段 F enqueue |
| `insights_kickoff` | 阶段 G enqueue |

每个 stage 抓 p50 / p95，以及 stage 占总时长比例（找瓶颈用）。

### 4.3 资源消耗指标

| 指标 | 单位 | 来源 |
|---|---|---|
| `worker_cpu_peak_percent` | % | cAdvisor / docker stats |
| `worker_mem_peak_mib` | MiB | 同上 |
| `neo4j_write_qps_avg` | QPS | `rate(codescalpel_graph_nodes_written_total[1m])` |
| `postgres_write_qps_avg` | QPS | pg_stat |
| `graph_write_wait_p95_seconds` | s | `codescalpel_graph_write_wait_duration_seconds` |

### 4.4 v1.1 P0.2 增量指标

新增（在 `0005 §5.2` 也会列）：

- `codescalpel_worker_fingerprint_skip_total{language}` (counter)
- `codescalpel_worker_fingerprint_skip_ratio` (gauge，由 worker 每次完成时 set)
- `codescalpel_worker_fingerprint_compute_seconds` (histogram)

---

## 5. 基准目标（v1.1 baseline 框架，留待首跑后填实测）

### 5.1 端到端 SLO 目标

| Fixture | 全量分析 wall_clock | 二次分析（零变化）skip | 单文件变化 UpdateFull |
|---|---|---|---|
| `go-small` | ≤ 30 s | ≤ 5 s | ≤ 35 s（不退化）|
| `go-medium` | ≤ 5 min | ≤ 5 s | ≤ 6 min |
| `go-large` | ≤ 25 min | ≤ 10 s | ≤ 28 min |
| `java-small` | ≤ 45 s | ≤ 5 s | ≤ 50 s |
| `java-medium` | ≤ 8 min | ≤ 5 s | ≤ 9 min |
| `rust-small` | ≤ 60 s | ≤ 5 s | ≤ 65 s |

**注**：这些是**目标 SLO**，首跑后会校准。go-large 25 min 是悲观估计，实际可能更快。

### 5.2 阶段耗时占比目标（go-small 全量）

仅作为"哪个阶段不合理"的诊断指引，不作硬阈值：

| stage | 占总时长比例 | 异常迹象 |
|---|---|---|
| zip_download + extract | < 15% | > 30% → 评估 S3 / MinIO 网络 |
| sandbox_prepare | < 5% | > 10% → sandbox 复用 |
| analyze | 40-60% | > 80% → analyzer 算法问题 |
| neo4j_write | 20-30% | > 50% → 限流 / 索引 |
| 其它 | < 10% | — |

### 5.3 增量收益验证（P0.2 核心）

| 场景 | 期望 | 验证方法 |
|---|---|---|
| 同 fixture 二次分析 | wall_clock 下降 ≥ 80%（30 s → ≤ 5 s）| 跑两次同 source.zip，比较 |
| 单文件改 1 行（同 fixture）| wall_clock ≤ baseline + 15% | 修改 source.zip 内一个文件，重打包 |
| 全文件 mtime 改 + 内容不变 | 仍走 skip（fingerprint 看内容 hash 不是 mtime）| `touch` 全部文件后重跑 |
| fingerprint compute 自身耗时 | < wall_clock × 1% | 看 `codescalpel_worker_fingerprint_compute_seconds` p95 |
| `fingerprint_skip_ratio` 维度 | nightly 平均 ≥ 30%（user 实际工作中很多重复触发）| 上线后观察 |

---

## 6. 压测脚本范式

### 6.1 目录结构

```
scripts/perf/worker/
├── lib/
│   ├── common.sh        # 共享函数（auth、wait_for_job、query_prom）
│   └── fixtures.sh      # fixture 加载、sha256 校验
├── run-fixture.sh       # 单 fixture 入口
├── run-incremental.sh   # P0.2 增量场景套件
├── compare-baseline.py  # 报告生成 + 与历史 baseline 对比
└── README.md
```

### 6.2 `run-fixture.sh` 主流程伪码

```bash
#!/usr/bin/env bash
# scripts/perf/worker/run-fixture.sh <fixture-id> [--profile pr|nightly|release]
set -euo pipefail

FIXTURE_ID=$1
PROFILE=${2:-nightly}
ROOT=$(git rev-parse --show-toplevel)
FIXTURE_DIR=$ROOT/tests/fixtures/perf/$FIXTURE_ID
RUN_DIR=$ROOT/runs/worker/$FIXTURE_ID-$(date +%Y%m%d%H%M%S)
mkdir -p "$RUN_DIR"

# 1. 校验 fixture
expected_sha=$(jq -r .sha256 "$FIXTURE_DIR/manifest.json")
actual_sha=$(sha256sum "$FIXTURE_DIR/source.zip" | cut -d' ' -f1)
[ "$expected_sha" = "$actual_sha" ] || { echo "fixture sha mismatch"; exit 1; }

LANG=$(jq -r .language "$FIXTURE_DIR/manifest.json")

# 2. 拿 token
TOKEN=$(./bin/code-scalpel auth login --email perf@codescalpel.local --password ... --json | jq -r .token)
export CS_API_TOKEN=$TOKEN

# 3. 起干净 project（不复用历史）
PROJECT_ID=$(./bin/code-scalpel projects create --name "perf-$FIXTURE_ID-$$" --language "$LANG" --json | jq -r .id)

# 4. 上传
./bin/code-scalpel projects upload "$PROJECT_ID" --file "$FIXTURE_DIR/source.zip"

# 5. 触发分析，记 start
T_START=$(date +%s.%N)
./bin/code-scalpel projects analyze "$PROJECT_ID" --language "$LANG" --wait
T_END=$(date +%s.%N)

WALL_CLOCK=$(awk "BEGIN {print $T_END - $T_START}")

# 6. 抓 Prometheus 指标快照
curl -s "http://localhost:9090/api/v1/query?query=codescalpel_analysis_stage_duration_seconds_sum" > "$RUN_DIR/stages.json"
curl -s "http://localhost:9090/api/v1/query?query=rate(codescalpel_graph_nodes_written_total[1m])" > "$RUN_DIR/neo4j_qps.json"

# 7. 抓节点 / 边 count
NODES=$(curl -s -H "Authorization: Bearer $TOKEN" \
        "http://localhost:8080/api/v1/projects/$PROJECT_ID/graph/catalog/summary" \
        | jq '[.data[].count] | add')

# 8. 写 result.json
jq -n --arg fid "$FIXTURE_ID" --arg lang "$LANG" \
      --argjson wc "$WALL_CLOCK" --argjson nodes "$NODES" \
      '{fixture: $fid, language: $lang, wall_clock_seconds: $wc, total_nodes: $nodes}' \
      > "$RUN_DIR/result.json"

# 9.（可选）写 benchmark_runs 表
python3 "$ROOT/scripts/perf/ingest.py" --domain worker_throughput --result "$RUN_DIR/result.json"

# 10. 清理
./bin/code-scalpel projects delete "$PROJECT_ID"

echo "wall_clock=${WALL_CLOCK}s nodes=$NODES → $RUN_DIR"
```

### 6.3 `run-incremental.sh`（P0.2 验证套件）

```bash
#!/usr/bin/env bash
# scripts/perf/worker/run-incremental.sh <fixture-id>
# 跑同一 fixture 4 次，分别验证 4 个 P0.2 场景
set -euo pipefail

FIXTURE=$1

echo "=== Round 1: cold full analyze ==="
./run-fixture.sh "$FIXTURE" --profile pr

echo "=== Round 2: identical re-analyze (expect skip) ==="
./run-fixture.sh "$FIXTURE" --profile pr   # 同 zip，期待 ≤ 5s

echo "=== Round 3: 1-file edited (expect FULL fallback no regression) ==="
./prepare-1file-edit.sh "$FIXTURE"
./run-fixture.sh "$FIXTURE" --profile pr

echo "=== Round 4: touch-only (mtime changed, content same → still skip) ==="
./prepare-touch-only.sh "$FIXTURE"
./run-fixture.sh "$FIXTURE" --profile pr

python3 ./compare-incremental.py "$FIXTURE" runs/worker/$FIXTURE-*
```

`compare-incremental.py` 输出 markdown 报告，判定 4 个场景的 PASS/FAIL。

---

## 7. PR / nightly / release 触发与时长预算

| 触发 | 跑什么 | 时长预算 |
|---|---|---|
| PR | `go-small` 全量 + 一次 skip 验证（共 2 round）| ≤ 2 分钟 |
| nightly | `go-small` + `java-small` + `rust-small` 各全量 + skip | ≤ 10 分钟 |
| nightly（额外）| `go-medium` 全量 + skip | ≤ 10 分钟 |
| release | 全 6 fixture + 4 round 增量套件 | ≤ 60 分钟 |
| 手动 `benchmark/worker-large` | `go-large` 全量 + skip | 一次 ≤ 30 分钟 |

PR gate fail-on-regression：`wall_clock` 相对前 7 天中位数上涨 > 25% → fail。

---

## 8. baseline 采集

首跑：

| 步 | 内容 |
|---|---|
| 1 | 在 main HEAD checkout 干净 build；compose up |
| 2 | 跑 release profile 全套（6 fixture × 4 round），连续 3 次 |
| 3 | `compare-baseline.py --baseline` 计算每 fixture × scenario 的中位数 + IQR |
| 4 | 把中位数写入 `tests/fixtures/perf/<fid>/baseline.json`，commit |
| 5 | 后续 PR / nightly 跟这份 baseline 比 |

`baseline.json` 示例：

```json
{
  "fixture": "go-small",
  "git_sha_baseline": "abc1234",
  "captured_at": "2026-06-01T03:14:15Z",
  "scenarios": {
    "full_analyze": { "wall_clock_p50": 23.4, "wall_clock_p95": 28.1 },
    "skip":          { "wall_clock_p50": 2.1,  "wall_clock_p95": 4.5 },
    "one_file_edit": { "wall_clock_p50": 24.8, "wall_clock_p95": 30.2 }
  }
}
```

baseline 更新需 PR review + 注明原因（如 fixture 升级 / 算法故意优化）。

---

## 9. 风险与对策

| 风险 | 概率 | 对策 |
|---|---|---|
| GH runner 慢于 self-hosted 导致绝对值不可比 | 高 | baseline 与对比必须**同环境**采集；CI 用专用 runner pool |
| fixture 漂移（被误改）导致历史不可比 | 中 | sha256 manifest 强校验，CI 启动时校 |
| Worker pool 自动扩缩让单 job 时长不稳 | 中 | bench 时固定 `PoolMinWorkers == PoolMaxWorkers == 1` |
| 异步阶段（embedding / insights）算不算 job 时长 | 中 | 严格：job_done 触发 metric，不等异步；异步阶段单独 benchmark |
| go-large fixture 占 CI 磁盘 | 中 | 仅 release / 手动 label 跑；不落 PR runner |

---

## 10. 不在 v1.1 范围

- **PARTIAL_UPDATE benchmark**（v1.1 P0.2 minimal 版不做 partial，所以 benchmark 也不做；v1.2 P1.3 落地时补）
- **多 Worker 并行吞吐**（同时跑 N 个 job 看是否被 graph write limiter 卡）→ v1.2
- **真实用户数据吞吐**（PII 顾虑 + 数据治理）→ 暂用合成 fixture

---

## 11. 参考

- `pkg/worker/worker.go`
- `pkg/metrics/metrics.go` worker / analysis section
- `pkg/coordination/` graph write limiter
- v1.1 RD §3（P0.2 详细设计）
