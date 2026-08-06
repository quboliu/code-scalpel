# 04-验证：v1.2 W13

- [x] `go build ./cmd/worker/... ./pkg/worker/...` PASS
- [x] `go vet ./cmd/worker/... ./pkg/worker/...` PASS
- [x] `go test ./pkg/worker/...` PASS `ok pkg/worker 0.077s`
- [x] router_test 4 case PASS：
  - `java engine on resolves java-jdt analyzer`
  - `java engine off resolves treesitter java analyzer`
  - `rust engine on resolves rust-analyzer`
  - `rust engine off resolves treesitter rust analyzer`

## 兼容性

env var 默认 false → 完全等价 v1.1 baseline 行为（Worker.New() 未传 registry 默认 DefaultRegistry，Resolve 失败 fallback 到原 w.analyzer）。
