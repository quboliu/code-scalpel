# 验证记录

## 结构检查

执行：

```bash
rg -n "func \(s \*Service\) (prepareDocAgentRequest|GeneratePlan)" pkg/api/doccreation/*.go
```

结果：

- `prepareDocAgentRequest` 位于 `plans_generation.go`
- `GeneratePlan` 位于 `plans_generation.go`
- `plans.go` 不再包含这两个 generation 方法

## 文件体积检查

执行：

```bash
wc -l pkg/api/doccreation/plans.go pkg/api/doccreation/plans_generation.go
```

结果：`plans.go` 为 294 行，新增 `plans_generation.go` 为 265 行。

## 格式化

执行：

```bash
gofmt -w pkg/api/doccreation/plans.go pkg/api/doccreation/plans_generation.go
```

结果：成功。

## 单包测试

执行：

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

## 回归测试

执行：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建验证

执行：

```bash
go build ./cmd/server
rm -f server
```

结果：构建通过，已删除本地构建产物。

## Diff 检查

执行：

```bash
git diff --check
```

结果：通过，无空白问题。

## 结论

本次变更只移动 Proposal generation implementation，未改变 `GeneratePlan` 方法签名、Plan 状态机、Proposal patch、EvidenceRefs、trace graph、auto apply、handler、DTO 或数据结构。验证通过。
