# 设计方案

## 候选方案

| 方案 | 内容 | 取舍 |
| --- | --- | --- |
| 保持现状 | 不移动函数 | 无风险，但继续降低 locality |
| 移动到 `proposal_context.go` | 保留函数 Interface，只换文件归属 | 行为不变，context 推导更集中 |
| 合并进 `proposal_apply.go` | 把推导函数放到调用方同文件 | apply 文件会继续膨胀，Depth 下降 |
| 抽成新 public Interface | 新建显式 resolver 类型 | 当前只有一个 Adapter，Seam 过早 |

## 最终方案

采用 `proposal_context.go`。该文件承载 Proposal apply context 推导，仍挂在 `Service` 私有方法上，不引入新的 public Interface。

## 架构判断

- Module：Proposal apply context 推导函数组。
- Interface：三个私有方法，输入 `db/userID/proposal`，输出 Revision 元数据。
- Implementation：patch 优先、Plan fallback、owner-scoped validation、JSON marshal fallback。
- Depth：caller 只知道要取 source/template/diagram metadata，不需要知道 patch 与 Plan fallback 的细节。
- Seam：仍在 `Service` 私有方法层，不新增 Adapter。
- Leverage：`applyPendingProposalWithTx` 继续用小 Interface 获取多段元数据。
- Locality：context 推导集中在一个文件，列表查询与应用上下文不互相污染。

## 实施切片

1. 创建 `proposal_context.go`，移动三段函数。
2. 从 `proposals.go` 删除对应函数。
3. `gofmt`。
4. 运行 rg 确认函数位置和调用。
5. 运行 Go 测试和 server build。

## 兼容性

函数名、参数、返回值、错误行为全部保持不变。无数据库和 HTTP Interface 变化。

## 回滚

回滚本任务提交即可；由于无数据变更，不需要迁移回滚。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
