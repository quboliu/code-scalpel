# 04-验证：v1.2 W14

- [x] `go build ./pkg/analyzer/...` PASS
- [x] `go vet ./pkg/analyzer/...` PASS
- [x] `go test ./pkg/analyzer/lsp/... ./pkg/analyzer/javajdt/... ./pkg/analyzer/rustanalyzer/...` 全 PASS：
  - lsp: 0.579s
  - javajdt: 0.446s
  - rustanalyzer: 0.343s
- [x] notification routing 单测：mock server 推无 id 的 `language/status Ready` → client.Notifications() ≤100ms 收到；同 request response 不受影响
- [x] javajdt mock 加速测试：0.10s（vs 5s baseline）— 证明 hard sleep 已替换为 notification wait
- [x] rustanalyzer mock 加速测试：0.09s
- [x] 向后兼容：所有 W6 / W6.1 / W8 / W9 / W10 现有 mock 单测全 PASS
- [x] W13 regression check：`go test ./pkg/worker/...` PASS（W13 + W14 不冲突）
