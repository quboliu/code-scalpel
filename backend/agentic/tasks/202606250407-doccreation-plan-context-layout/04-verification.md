# 验证记录

## 结构检查

Plan 生成上下文加载逻辑已抽到内部 helper：

```text
pkg/api/doccreation/plan_generation_context.go:10: type planGenerationContext struct
pkg/api/doccreation/plan_generation_context.go:16: func (s *Service) preparePlanGenerationContextWithDB(...)
pkg/api/doccreation/plans_generation.go:42: generationContext, err := s.preparePlanGenerationContextWithDB(tx, userID, plan)
```

文件行数变化：

- `plans_generation.go`：111 行降到 97 行
- `plan_generation_context.go`：新增 41 行
- `service_generation_test.go`：新增 GeneratePlan 上下文测试

## 新增测试覆盖

新增 `TestGeneratePlanBuildsProposalWithPlanContext`，验证：

- source project ids 写入 Proposal patch JSON。
- diagram set ids、diagram usages、namespace chain 写入 Proposal patch JSON。
- template version/id/slug/name/version no 写入 Proposal patch JSON。
- project/template/diagram 三类 evidence refs 写入 Proposal。

## 测试与构建

| 验证项 | 结果 |
| --- | --- |
| `gofmt -w pkg/api/doccreation/plan_generation_context.go pkg/api/doccreation/plans_generation.go pkg/api/doccreation/service_generation_test.go` | 通过 |
| `go test -count=1 ./pkg/api/doccreation` | 通过 |
| `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| `go build ./cmd/server` | 通过 |
| `rm -f server` | 已清理构建产物 |
| `git diff --check` | 通过 |

## 行为结论

本切片没有修改 `GeneratePlan`、Proposal 构造或 apply 的外部 Interface。source project、template、diagram references 仍在同一事务内加载；`plan.SourceProjectIDs` 仍会被规范化后写回内存字段，以保持 preview/render 行为。新增测试补上此前缺失的 GeneratePlan 上下文证据。
