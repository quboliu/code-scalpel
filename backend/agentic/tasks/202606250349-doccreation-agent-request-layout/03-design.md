# 设计方案

## 候选方案

| 方案 | 内容 | 判断 |
| --- | --- | --- |
| A | 不移动，只继续拆 `GeneratePlan` 事务 | agent request 知识继续占据 Plan 生成文件顶部，后续拆分时干扰仍在 |
| B | 把 `prepareDocAgentRequest` 移到 `agent_runner.go` | runner 文件会同时承载 runner Interface、engine Adapter、request 装配 Implementation，Locality 变差 |
| C | 新建 `agent_request.go` 承载 request 装配 | 文件名和测试名对齐，agent request 的 Interface 与 Implementation 更容易一起定位 |

## 最终方案

采用方案 C。

## 变更点

- 新增 `pkg/api/doccreation/agent_request.go`。
- 将 `prepareDocAgentRequest` 原样移动到新文件。
- 从 `plans_generation.go` 删除该函数，保留 `GeneratePlan` 调用不变。
- 运行 `gofmt`。

## Interface 与 Seam

本切片不新增外部 Seam，也不修改 `DocAgentRunner` Interface。`prepareDocAgentRequest` 仍是 `Service` 的内部方法；调用方只需知道 `GeneratePlan` 的原有 Interface。

## Leverage 与 Locality

- Leverage：后续调整 agent request 的模板选择、source project 验证、diagram set 装配时，可以集中在 `agent_request.go`。
- Locality：`plans_generation.go` 更聚焦 Plan → Proposal 的事务闭环，减少阅读时的概念切换。

## 验证方案

1. `rg` 确认函数定义与调用位置。
2. `go test -count=1 ./pkg/api/doccreation`。
3. `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
4. `go build ./cmd/server`。
5. `git diff --check`。
