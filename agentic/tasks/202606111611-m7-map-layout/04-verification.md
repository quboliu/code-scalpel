# 验证记录：M7 地图级确定性布局 P1

## 构建

命令：

```bash
GOCACHE=/tmp/go-build-cache-m7 go build ./...
```

结果：通过。

## 全量测试

命令：

```bash
GOCACHE=/tmp/go-build-cache-m7 go test ./...
```

结果：通过。全仓包测试均为 `ok` 或 `[no test files]`，未新增 `t.Skip`，未删除测试。

## 布局库基准

命令：

```bash
GOCACHE=/tmp/go-build-cache-m7 go test ./pkg/graph/layout -bench='Benchmark(Compute|Louvain)Synthetic1e(3|4|5)$' -benchtime=1x -run '^$'
```

最终结果：

```text
BenchmarkComputeSynthetic1e3-8        1      1985609 ns/op       2069992 B/op       1133 allocs/op
BenchmarkComputeSynthetic1e4-8        1     32987544 ns/op      21360912 B/op      10695 allocs/op
BenchmarkComputeSynthetic1e5-8        1    587559755 ns/op     224851464 B/op     108311 allocs/op
BenchmarkLouvainSynthetic1e3-8        1      1734689 ns/op       1107216 B/op      16561 allocs/op
BenchmarkLouvainSynthetic1e4-8        1     21816902 ns/op      11216920 B/op     165058 allocs/op
BenchmarkLouvainSynthetic1e5-8        1    341613214 ns/op     113038568 B/op    1936536 allocs/op
PASS
```

备注：首次基准暴露 Louvain 每节点重算 community key 的热点，1e5 档位卡住；已停止该进程，改为每轮预计算 key 后复跑通过。
