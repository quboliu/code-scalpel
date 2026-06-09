# 04 验证

- `go build ./...` → exit 0。
- `go vet ./pkg/api/access/ ./pkg/api/project/ ./pkg/api/diagramparadigm/` → 无告警。
- `go test ./pkg/api/access/`：CanRead（6 例 owner/other×private/shared+nil owner）、CanMutate（owner/non-owner/nil）、VisibleClause（owner-only / owner-or-shared）全 PASS。
- `go test ./...`（全量）→ 44 包 ok，0 FAIL（含 diagramparadigm/service_test 回归）。
- 等价：见 03 谓词代数论证（迁移前后结果集/分支逐项相等）。
- 症状级 live：本片纯读路径谓词等价（代数证 + 全量回归），未单独起栈冒烟；若铺开到更多 service 或动 mutate/fork，再按 P 级跨表面 live 验证（用他人私有资产试访问确认仍被拒）。
