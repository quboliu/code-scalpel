# 0004 — Neo4j 查询性能基准

> 状态：设计稿（Draft）
> 版本：v1.1-p0.4-design-r1
> 关联：`0001-perf-benchmark-overview.md` §1.4、`pkg/graph/neo4j/client.go`、`pkg/mcp/server.go`

---

## 1. 背景

Neo4j 是 CS 图谱的真理来源。Agent / MCP / Draw V3 / Generation 在做"看 X 的调用链"、"找 X 的实现"、"impact radius" 类查询时全部走 Neo4j。查询性能直接决定：

- **用户体验**：进图谱页 / 查 callee 的 spinner 时间
- **Agent 行为**：超时会让 Agent 放弃 graph-first 退回 file-read，违反 v1.1 P0.3 graph-first 原则
- **成本**：慢查询累积让 Bolt 连接 / Neo4j JVM 占用拉高

v1.0 既无 Cypher latency 基准也无各 MCP tool 的 SLO，本设计补齐。

---

## 2. 关键查询场景

CS 的 Cypher 查询来源：

- `pkg/graph/neo4j/client.go`（200+ 查询方法）
- `pkg/mcp/server.go` 注册的 20+ MCP tool（每个 tool 底下挂 1-3 个 cypher）
- `pkg/api/graph/handler.go` HTTP endpoint 直调的查询

按"图遍历复杂度 × 用户频度"分三类：

### 2.1 单跳类（high freq, low latency）

| 场景 | 涉及 cypher 模板 | MCP tool | SLO p95 |
|---|---|---|---|
| FTS 关键词搜实体 | `db.index.fulltext.queryNodes('entity_fulltext', $q)` | `search_entities` | ≤ 100 ms |
| 单实体详情 | `MATCH (n:Entity {project_id, id})` | `get_entity_detail` | ≤ 50 ms |
| 实体直接关系 | `MATCH (n)-[r]->(m) WHERE n.id=$id LIMIT $k` | `get_entity_relations` | ≤ 100 ms |
| 文件声明列表 | `MATCH (f:File)<-[:DECLARED_IN]-(e) WHERE f.path=$p` | `get_file_declarations` | ≤ 80 ms |
| 包内容列表 | `MATCH (p:Package {id})-[:CONTAINS]->(c)` | `list_package_contents` | ≤ 100 ms |
| catalog 类型计数 | `MATCH (n {project_id}) RETURN labels(n), count(*)` | `get_catalog_summary` | ≤ 150 ms |

### 2.2 多跳类（medium freq, medium latency）

| 场景 | 涉及 cypher 模板 | MCP tool | SLO p95 |
|---|---|---|---|
| Caller 1-2 跳 | `MATCH (caller)-[:CALLS*1..2]->(callee {id})` | `get_callers` | ≤ 300 ms |
| Callee 1-2 跳 | `MATCH (n {id})-[:CALLS*1..2]->(callee)` | `get_callees` | ≤ 300 ms |
| 调用路径 shortestPath | `MATCH path = shortestPath((a)-[:CALLS*]->(b))` | `get_call_path` | ≤ 500 ms |
| 实现关系 | `MATCH (impl)-[:IMPLEMENTS]->(iface {id})` | `get_implementations` | ≤ 200 ms |
| 反查 type 实现的接口 | `MATCH (t {id})-[:IMPLEMENTS]->(i)` | `get_interfaces_of` | ≤ 200 ms |
| 传递依赖 | `MATCH (a)-[:DEPENDS_ON*1..5]->(b)` | `get_transitive_deps` | ≤ 500 ms |

### 2.3 聚合 / 多跳深度类（low freq, high latency tolerable）

| 场景 | 涉及 cypher 模板 | MCP tool | SLO p95 |
|---|---|---|---|
| impact radius | `MATCH (n)<-[:CALLS|DEPENDS_ON*1..4]-(affected)` + 去重计数 | `analyze_impact` | ≤ 2 s |
| 调用热点聚合 | `MATCH ()-[:CALLS]->(callee) GROUP BY callee LIMIT 50` | `get_call_hotspots` | ≤ 1 s |
| 循环依赖检测 | `MATCH path = (n)-[:DEPENDS_ON*2..6]->(n)` | `detect_circular_deps` | ≤ 3 s |
| 复杂度报告 | `MATCH (f:Function) RETURN avg(f.cyclomatic), ...` | `get_complexity_report` | ≤ 1 s |
| 死代码检测 | 多步聚合 + label 过滤 | `detect_dead_code` | ≤ 3 s |
| 字段读写分析 | `MATCH (f:Function)-[:READS|WRITES]->(field {id})` | `get_field_access` | ≤ 500 ms |
| 耦合度报告 | 多包跨边聚合 | `get_coupling_report` | ≤ 2 s |
| goroutine 启动统计 | Go 专属 `MATCH (g:GoroutineLaunch)` | `get_goroutine_launches` | ≤ 500 ms |

### 2.4 写入类（worker 路径，独立于 read benchmark）

写入 latency 不在本文档范围（属 `0003`），但读路径的索引完备性直接受写路径影响，本文档仅提示：写入按 `pkg/graph/neo4j/client.go:180-202` 创建的 21 个索引覆盖。

---

## 3. SLO 表（汇总）

| 类别 | p50 | p95 | p99 | 错误率 |
|---|---|---|---|---|
| 单跳 | < 30 ms | < 100 ms | < 250 ms | < 0.1% |
| 多跳 (1-2 hop) | < 80 ms | < 300 ms | < 800 ms | < 0.5% |
| 多跳深度 / 聚合 | < 300 ms | < 1 s | < 3 s | < 1% |
| FTS | < 30 ms | < 100 ms | < 200 ms | < 0.1% |
| Vector search | < 50 ms | < 200 ms | < 500 ms | < 0.5%（需进一步核实索引启用状态）|

**所有 SLO 均假设 fixture = `go-medium` 规模（5000 文件，估算 50k 节点 + 200k 边）**。go-large 规模 SLO 单列：

| 类别（go-large）| p50 | p95 |
|---|---|---|
| 单跳 | < 50 ms | < 200 ms |
| 多跳 | < 200 ms | < 800 ms |
| 聚合 | < 1 s | < 5 s |

---

## 4. 压测脚本范式

### 4.1 工具

- 不引第三方 Neo4j 压测工具（如 `cypher-benchmark-tool`）
- 直接用 **Go 单文件 binary** 驱动 bolt driver（与 CS 同语言、同 driver、同 session 行为，避免假对照）
- 输出 JSON，落 `benchmark_runs` 表

### 4.2 目录结构

```
scripts/perf/neo4j/
├── cmd/
│   └── neo4j-bench/
│       └── main.go          # Go binary: --queries queries.yaml --runs 100 --concurrency 4
├── queries/
│   ├── single-hop.yaml      # 单跳类查询模板 + 参数生成器
│   ├── multi-hop.yaml
│   └── aggregation.yaml
├── runs/                    # 输出目录
└── README.md
```

### 4.3 query 描述 schema（`queries/*.yaml`）

```yaml
# scripts/perf/neo4j/queries/single-hop.yaml
queries:
  - id: search_entities_fulltext
    category: single_hop
    mcp_tool: search_entities
    cypher: |
      CALL db.index.fulltext.queryNodes('entity_fulltext', $q)
      YIELD node, score
      WHERE node.project_id = $pid
      RETURN node.id, score
      LIMIT $topk
    params:
      pid: "${PROJECT_ID}"
      q:   { sample_from: keywords.txt }   # 每次 run 抽一个关键词
      topk: 20
    slo_p95_ms: 100
    runs: 200

  - id: get_entity_detail
    category: single_hop
    mcp_tool: get_entity_detail
    cypher: |
      MATCH (n:Entity {project_id: $pid, id: $eid})
      RETURN n
    params:
      pid: "${PROJECT_ID}"
      eid: { sample_from: entity_ids.txt }
    slo_p95_ms: 50
    runs: 500
```

`sample_from` 让每次 run 抽不同参数，避免单点缓存命中导致假美化。

### 4.4 Go binary 主流程伪码

```go
// scripts/perf/neo4j/cmd/neo4j-bench/main.go
//
// Usage:
//   go run ./scripts/perf/neo4j/cmd/neo4j-bench \
//       --uri bolt://localhost:7687 \
//       --user neo4j --pass password \
//       --project $PROJECT_ID \
//       --queries scripts/perf/neo4j/queries/single-hop.yaml \
//       --out runs/neo4j-single-hop-$(date +%s).json

package main

import (
    "context"
    "encoding/json"
    "flag"
    "math"
    "sort"
    "sync"
    "time"

    "github.com/neo4j/neo4j-go-driver/v5/neo4j"
    "gopkg.in/yaml.v3"
)

type Query struct {
    ID         string
    Category   string
    Cypher     string
    Params     map[string]interface{}
    SLOp95Ms   float64
    Runs       int
}

type Result struct {
    ID          string    `json:"id"`
    Category    string    `json:"category"`
    Runs        int       `json:"runs"`
    Latencies   []float64 `json:"-"`
    P50ms       float64   `json:"p50_ms"`
    P95ms       float64   `json:"p95_ms"`
    P99ms       float64   `json:"p99_ms"`
    ErrCount    int       `json:"error_count"`
    SLOp95Ms    float64   `json:"slo_p95_ms"`
    Pass        bool      `json:"pass"`
}

func percentile(sorted []float64, p float64) float64 {
    if len(sorted) == 0 { return math.NaN() }
    idx := int(math.Ceil(p/100*float64(len(sorted)))) - 1
    if idx < 0 { idx = 0 }
    if idx >= len(sorted) { idx = len(sorted) - 1 }
    return sorted[idx]
}

func main() {
    var uri, user, pass, proj, queriesPath, outPath string
    var concurrency int
    flag.StringVar(&uri, "uri", "bolt://localhost:7687", "neo4j bolt uri")
    flag.StringVar(&user, "user", "neo4j", "user")
    flag.StringVar(&pass, "pass", "", "password")
    flag.StringVar(&proj, "project", "", "project_id (substituted into $pid)")
    flag.StringVar(&queriesPath, "queries", "", "yaml file with queries")
    flag.StringVar(&outPath, "out", "result.json", "output json")
    flag.IntVar(&concurrency, "concurrency", 4, "parallel sessions")
    flag.Parse()

    driver, err := neo4j.NewDriverWithContext(uri, neo4j.BasicAuth(user, pass, ""))
    if err != nil { panic(err) }
    defer driver.Close(context.Background())

    queries := loadQueries(queriesPath, proj)
    sem := make(chan struct{}, concurrency)
    var wg sync.WaitGroup

    results := make([]*Result, 0, len(queries))
    for _, q := range queries {
        r := &Result{ID: q.ID, Category: q.Category, SLOp95Ms: q.SLOp95Ms}
        // sequential per-query loop, concurrent across queries
        wg.Add(1)
        sem <- struct{}{}
        go func(q Query, r *Result) {
            defer wg.Done()
            defer func() { <-sem }()
            session := driver.NewSession(context.Background(), neo4j.SessionConfig{
                AccessMode: neo4j.AccessModeRead,
            })
            defer session.Close(context.Background())

            for i := 0; i < q.Runs; i++ {
                p := q.Params  // TODO: 实际实现要每次重新 sample
                t0 := time.Now()
                _, err := session.ExecuteRead(context.Background(),
                    func(tx neo4j.ManagedTransaction) (interface{}, error) {
                        res, err := tx.Run(context.Background(), q.Cypher, p)
                        if err != nil { return nil, err }
                        return res.Collect(context.Background())
                    })
                elapsed := float64(time.Since(t0).Microseconds()) / 1000.0
                if err != nil { r.ErrCount++; continue }
                r.Latencies = append(r.Latencies, elapsed)
            }
            sort.Float64s(r.Latencies)
            r.Runs = len(r.Latencies)
            r.P50ms = percentile(r.Latencies, 50)
            r.P95ms = percentile(r.Latencies, 95)
            r.P99ms = percentile(r.Latencies, 99)
            r.Pass = r.P95ms <= r.SLOp95Ms && r.ErrCount < r.Runs/100
        }(q, r)
        results = append(results, r)
    }
    wg.Wait()

    out, _ := json.MarshalIndent(results, "", "  ")
    writeFile(outPath, out)

    // exit non-zero if any SLO failed → CI gate
    for _, r := range results {
        if !r.Pass { osExit(1) }
    }
}

// helpers: loadQueries / writeFile / osExit, omitted for brevity.
```

### 4.5 数据集准备

- 跑 benchmark 前必须先用 `0003` 的 `go-medium` fixture 跑完一次全量分析 → 拿 `PROJECT_ID`
- `entity_ids.txt`、`keywords.txt`、`function_ids.txt` 等参数池由一次性脚本生成（`scripts/perf/neo4j/prepare-params.sh`）：
  - `entity_ids.txt`：`MATCH (n:Entity {project_id}) RETURN n.id LIMIT 500`
  - `keywords.txt`：`MATCH (n:Entity {project_id}) RETURN n.name LIMIT 200`（随机抽 200 个真实名）
  - `function_ids.txt`：`MATCH (f:Function {project_id}) RETURN f.id LIMIT 200`

每次 benchmark 跑前重新生成（保证 dataset 一致性）。

---

## 5. Cypher 优化纪律

这部分**不是 benchmark 而是预防性规范**。CS 在 v1.0 已经踩过一些坑，整理成 v1.1 强制规则：

### 5.1 索引覆盖（必须）

| 规则 | 出处 |
|---|---|
| 所有 `MATCH (n:Label {project_id, ...})` 必须依赖 `idx_<label>_project` | 见 `pkg/graph/neo4j/client.go:182-201` |
| 跨 label 查询（`MATCH (n {project_id})`，不指定 label）必须依赖 `idx_entity_project_id` | 同上 |
| 按 `qualified_name` / `file` 过滤走 `idx_entity_qualified_name` / `idx_entity_file` | 同上 |
| FTS 走 `entity_fulltext` 索引（`db.index.fulltext.queryNodes`）| 见 `client.go:242` |
| Vector search 走 `entity_embedding` 索引 | 见 `client.go:222` |

新增查询 PR review 必须验证 EXPLAIN 走索引（不走时阻塞 merge）。

### 5.2 LIMIT / SKIP 用法

- **必须**给所有用户面查询加 `LIMIT`（默认 ≤ 500，UI 列表 ≤ 100）
- 不用 `SKIP $offset` 做大偏移分页（O(n) 扫表）；用 `id > $cursor` keyset pagination
- 多跳查询的 `LIMIT` 放外层而不是内层（避免提前截断中间结果导致漏边）

### 5.3 WITH 中间聚合避免笛卡尔积

反例：

```cypher
MATCH (a:Function {project_id: $pid})
MATCH (b:Function {project_id: $pid})  // ← 笛卡尔积！
WHERE a <> b AND a.cyclomatic > b.cyclomatic
RETURN a, b
```

正例：先 `MATCH a` 后 `WITH a` 再 `MATCH b`，并用关系约束：

```cypher
MATCH (a:Function {project_id: $pid})
WHERE a.cyclomatic > 10
WITH a
MATCH (a)-[:CALLS]->(b:Function)   // ← 通过关系收敛
RETURN a, b
LIMIT 50
```

### 5.4 多跳的边长上限

- 单跳：`-[:REL]->`，明确写
- 多跳查询：`*1..N` 必须给 N 上限（**不允许** `*` 或 `*1..`），CS 当前默认上限 5
- 路径查询用 `shortestPath()` / `allShortestPaths()` 而非全枚举

### 5.5 写路径不在 read benchmark 之列

写路径有独立的 graph write limiter（`pkg/coordination/`）和 metrics。read benchmark 跑期间应该**没有 worker 在写**（保持 Neo4j 状态稳定）。

---

## 6. 与 v1.1 P0.1 封闭词表的关系

P0.1 要求把 Neo4j label / relation 收敛到 `proto/ir/v1/analysis.proto` 的 18 NodeType + 32 EdgeType。这对 benchmark 有几个影响：

### 6.1 收敛前的问题

- 当前 writer 把未识别 enum 静默写成 `RELATED`（v1.1 RD §0 已提）
- benchmark 跨语言查询时，`MATCH ()-[:CALLS]->()` 在 Go 项目能用，Java 项目可能没正确写出 `CALLS` → 假数据
- 词表统一前的 benchmark 数据是污染源，**不要拿来作 baseline**

### 6.2 收敛后的收益

- benchmark 可以按 `edge_kind` 做 dimensional cut（`codescalpel_neo4j_edges_total{project_id, edge_kind}`，见 `0005 §5.2`）
- 同一个 cypher 在 Go / Java / Rust 项目跑结果可比（统一 label / relation 名）
- 词表 schema 演进时，benchmark 套件能立刻发现"哪个语言哪个边没写出来"

### 6.3 实施顺序

1. P0.1 词表 enum + writer validation 落地（**先**）
2. 跑一次 `0003` Worker bench，确认所有 fixture 在 Neo4j 里产生**封闭词表内**的 label / relation
3. 才采集 `0004` Neo4j read benchmark baseline

逆序会让 baseline 包括 stale `RELATED` 边的查询路径，未来词表统一后 benchmark 失真。

---

## 7. PR / nightly / release 矩阵

| 触发 | queries 集合 | runs / query | 时长 |
|---|---|---|---|
| PR | core-7（每类挑 2-3 个高频）| 50 | ≤ 2 分钟 |
| nightly | single-hop.yaml + multi-hop.yaml（全）| 200 | ≤ 5 分钟 |
| release | 全 3 个 yaml | 500 | ≤ 15 分钟 |

PR gate：任一 query p95 超 SLO × 1.3 → fail。

---

## 8. 报警

新增到 `deployments/prometheus/perf_alerts.yml`（实施时落地）：

```yaml
groups:
  - name: neo4j_perf
    rules:
      - alert: Neo4jQueryP95Regression
        expr: |
          histogram_quantile(0.95,
            sum by (le, operation) (rate(codescalpel_graph_query_duration_seconds_bucket[5m]))
          ) > 1.0
        for: 10m
        labels:
          severity: P2
        annotations:
          summary: "Neo4j query p95 > 1s (operation={{ $labels.operation }})"
      - alert: Neo4jQueryErrorBurst
        expr: rate(codescalpel_graph_query_errors_total[5m]) > 0.05
        for: 5m
        labels:
          severity: P1
```

（前提：`codescalpel_graph_query_errors_total` 在 `0005 §5.2 Graph metrics` 增加。）

---

## 9. 风险与对策

| 风险 | 概率 | 对策 |
|---|---|---|
| Neo4j page cache 命中波动让单次 latency 抖 | 高 | bench 前先 warmup 跑一遍丢弃；不重启 Neo4j |
| `entity_ids.txt` 样本不均（都集中在某个 package）让查询失真 | 中 | sample 用 stratified（按 label / package 分层）|
| FTS 索引 build 没完成就 benchmark | 中 | bench 启动前 `CALL db.awaitIndex('entity_fulltext')` |
| Vector index dimensions 不匹配导致 vector search fallback | 中 | bench 启动前校验 `dimensions == EMBEDDING_DIMENSIONS` |
| 多跳查询 `*1..5` 上限被 cypher 改成 `*1..10` 让 latency 起飞 | 中 | code review 强制；perf_alerts 兜底 |

---

## 10. 不在 v1.1 范围

- Neo4j 多实例 / 集群压测
- 跨 project 查询性能（CS 当前查询 100% 带 `project_id` 过滤，跨 project 无业务场景）
- HA failover 期间查询性能

---

## 11. 参考

- `pkg/graph/neo4j/client.go`
- `pkg/mcp/server.go`
- Neo4j Cypher Best Practices: https://neo4j.com/docs/cypher-manual/current/styleguide/
- Neo4j EXPLAIN / PROFILE: https://neo4j.com/docs/cypher-manual/current/query-tuning/
- v1.1 RD §1.3（封闭词表）、§2（P0.1）
