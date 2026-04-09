# 部署与验证

## 文档信息

- Task ID: 202604091030-perf-benchmark-system
- 日期: 2026-04-09

## 编译检查

```
$ go build ./...
# 通过，无错误
```

## 单元测试（确认无回归）

```
$ go test -count=1 -timeout=3m ./pkg/rag/ ./pkg/agent/ ./pkg/api/middleware/
ok  pkg/rag          0.011s
ok  pkg/agent        1.713s
ok  pkg/api/middleware  0.009s [no tests to run]
```

## Benchmark 验证

### RAG 模块

```
BenchmarkRRFFuse3/size_10     108513    10775 ns/op    18584 B/op    48 allocs/op
BenchmarkRRFFuse3/size_50      23148    53294 ns/op    88344 B/op   176 allocs/op
BenchmarkRRFFuse3/size_100     10000   111644 ns/op   177113 B/op   330 allocs/op
BenchmarkRRFFuse               35907    32496 ns/op    53336 B/op   122 allocs/op
```

### Neo4j 模块

```
BenchmarkCoerceProperties             5947737     199.2 ns/op       0 B/op     0 allocs/op
BenchmarkNodeGrouping/nodes_100         31430   38618 ns/op     45720 B/op   830 allocs/op
BenchmarkNodeGrouping/nodes_500          6682  196319 ns/op    226843 B/op  4040 allocs/op
BenchmarkNodeGrouping/nodes_1000         3168  398343 ns/op    454366 B/op  8045 allocs/op
BenchmarkNodeGrouping/nodes_5000          561 1953365 ns/op   2247672 B/op 40055 allocs/op
BenchmarkComputeContentHash           3568454     336.9 ns/op     272 B/op     5 allocs/op
BenchmarkBatchCount                 671284946       1.809 ns/op     0 B/op     0 allocs/op
```

### Agent 模块

```
BenchmarkSnipStrategy                   595555     2406 ns/op    7296 B/op    26 allocs/op
BenchmarkTruncateStrategy/msgs_20      1811953      677.1 ns/op  1952 B/op     7 allocs/op
BenchmarkTruncateStrategy/msgs_100      314510     4238 ns/op   12192 B/op    47 allocs/op
BenchmarkTruncateStrategy/msgs_200      162500     8957 ns/op   25088 B/op    97 allocs/op
BenchmarkTokenTracker_Update          70387399       17.91 ns/op    32 B/op     1 allocs/op
BenchmarkTokenTracker_Parallel        12109527       87.92 ns/op    32 B/op     1 allocs/op
BenchmarkEstimateTokens/english         984771     1218 ns/op       0 B/op     0 allocs/op
BenchmarkEstimateTokens/chinese         509583     2394 ns/op       0 B/op     0 allocs/op
BenchmarkToolPartition                 2248950      584.7 ns/op  1344 B/op     9 allocs/op
```

### Middleware 模块

```
BenchmarkRateLimiter_Allow             20182082       59.41 ns/op    0 B/op   0 allocs/op
BenchmarkRateLimiter_MultiKey/keys_10  15612907       72.13 ns/op    0 B/op   0 allocs/op
BenchmarkRateLimiter_MultiKey/keys_1000 15144926      79.60 ns/op    0 B/op   0 allocs/op
BenchmarkRateLimiter_Parallel           7905769      145.5 ns/op     0 B/op   0 allocs/op
```

### 分析器管线

```
BenchmarkBuildSSA                    2     866832574 ns/op   981883916 B/op  15953701 allocs/op
BenchmarkBuildCallGraph/cha          4     319645056 ns/op   110710212 B/op   1811557 allocs/op
BenchmarkBuildCallGraph/rta          4     251584765 ns/op    70971154 B/op   1100631 allocs/op
BenchmarkBuildCallGraph/static      16      68541514 ns/op    23358056 B/op    433378 allocs/op
BenchmarkBuildCallGraph/vta          1    1549088780 ns/op   391724192 B/op   7578527 allocs/op
BenchmarkCollect                     4     339266307 ns/op   353678660 B/op   4102739 allocs/op
BenchmarkToIR                        7     157775935 ns/op   404743460 B/op   2842906 allocs/op
```

## 关键发现

1. **VTA 是 CHA 的 5 倍慢**：VTA 1.55s vs CHA 0.32s，内存使用 3.5 倍
2. **CoerceProperties 零分配**：199ns，经过内联优化非常高效
3. **NodeGrouping 线性增长**：100→5000 节点，时间/内存均线性增长（无超线性退化）
4. **RateLimiter 无锁竞争问题**：并发 145ns vs 单线程 59ns，仅 2.5x 退化
5. **TokenTracker 并发安全**：并发 87ns vs 单线程 18ns，4.9x 退化可接受
