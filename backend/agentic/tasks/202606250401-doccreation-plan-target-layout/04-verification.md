# 验证记录

## 结构检查

目标 Document 准备逻辑已抽到内部 helper：

```text
pkg/api/doccreation/plan_target_document.go:10: func (s *Service) preparePlanTargetDocumentWithDB(...)
pkg/api/doccreation/plans_generation.go:61: doc, currentRevision, err = s.preparePlanTargetDocumentWithDB(tx, userID, plan)
```

文件行数变化：

- `plans_generation.go`：138 行降到 111 行
- `plan_target_document.go`：新增 42 行
- `service_generation_test.go`：新增空目标路径测试

## 新增测试覆盖

新增 `TestGeneratePlanCreatesTargetDocumentWhenPlanHasNoTarget`，验证：

- Plan 无 `TargetDocumentID` 时 `GeneratePlan` 会创建 Document。
- 返回的当前 Revision 是该 Document 的初始 Revision。
- Document 的 `CurrentRevisionID` 指向初始 Revision。
- Proposal 的 `DocumentID` 指向新建 Document。
- 数据库中的 Plan 已回写 `TargetDocumentID`，并标记为 `executed`。

## 测试与构建

| 验证项 | 结果 |
| --- | --- |
| `gofmt -w pkg/api/doccreation/plan_target_document.go pkg/api/doccreation/plans_generation.go pkg/api/doccreation/service_generation_test.go` | 通过 |
| `go test -count=1 ./pkg/api/doccreation` | 通过 |
| `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| `go build ./cmd/server` | 通过 |
| `rm -f server` | 已清理构建产物 |
| `git diff --check` | 通过 |

## 行为结论

本切片没有修改 `GeneratePlan` 的外部 Interface，也没有修改 Document 创建、Revision 选择、Proposal 构造或 auto apply 行为。新增测试补上此前缺失的空目标路径证据，证明抽取后的内部 Module 保持 Plan target/status 回写行为。
