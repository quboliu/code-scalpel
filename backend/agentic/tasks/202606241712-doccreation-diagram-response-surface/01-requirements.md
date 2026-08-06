# 需求分析

## 背景

上一轮 `202606241703-doccreation-diagram-asset-publisher` 已经把 `doccreation.Service` 的 Diagram asset 写入 seam 收口为 doccreation 自有 request/interface，但 `doccreation` 的 HTTP response 表面仍直接复用 `diagramset` 的 response DTO 与 mapper。

这会让 Workbench Doc 的保存 Proposal 图表资产路径继续把 `diagramset` 的 Go response interface 暴露到 `doccreation`，module locality 不足。

## 目标

- `pkg/api/doccreation` 为保存 Proposal 图表资产 response 拥有自己的 Go DTO 与 mapper。
- `SaveProposalDiagramAssetResponse` 的 JSON 字段和字段语义保持兼容。
- `pkg/api/doccreation/handler.go` 不再 import `pkg/api/diagramset`。
- `pkg/api/doccreation/dto.go` 不再因为保存图表资产 response import `pkg/api/diagramset`。

## 非目标

- 不修改 `/doc-creation/proposals/:id/diagrams` route、request body 或 response JSON。
- 不修改 `diagramset` module 的公开 response DTO。
- 不处理 `doccreation` 对 `doccollection` / `space` response DTO 的剩余依赖。
- 不处理 GitHub/Dependabot 安全告警。

## 用户故事

1. 作为维护者，我希望 Workbench Doc 的图表资产保存 response 由 `doccreation` 自己表达，以便后续调整 Document / Proposal 流程时不需要理解 `diagramset` HTTP DTO 的内部演进。
2. 作为前端调用方，我希望保存 Proposal 图表资产接口返回的 JSON 不变，以便现有 Workbench Doc 保存与复用流程不受影响。
3. 作为测试维护者，我希望 mapper 有局部测试覆盖，以便字段兼容性由 `doccreation` 自己的测试面守住。

## 输入与输出

- 输入：当前 `doccreation` handler/dto、`diagramset` response DTO 与 mapper、前端 `DocCreationSaveDiagramAssetResponse` 类型、smoke 脚本字段断言。
- 输出：doccreation-local diagram asset response DTO、mapper、测试与任务交付文档。

## 影响范围

- 后端代码：
  - `pkg/api/doccreation/dto.go`
  - `pkg/api/doccreation/handler.go`
  - `pkg/api/doccreation/service_test.go` 或新增/复用 DTO mapper 测试
- 不涉及数据库 schema、配置、部署脚本或生产运行参数。

## 约束

- 外部 JSON 必须保持兼容，尤其是 `diagram_set`、`diagram_set_version`、`diagram_block`。
- 时间格式继续使用 UTC `2006-01-02T15:04:05Z`。
- 空 JSON 字段 fallback 保持与 `diagramset.ToVersionResponse` 一致。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 本地 mapper 漏字段 | 前端保存图表后缺信息 | 对照 `diagramset` response 字段完整迁移并补单元测试 |
| 时间 / JSON fallback 行为漂移 | smoke 或前端渲染异常 | 复用 `formatTime` / `rawOrDefault` 语义 |
| 过度扩大范围 | 影响 doccollection / space 发布路径 | 本轮只收保存 Proposal 图表资产 response |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | `handler.go` 不再依赖 `diagramset` response mapper | `rg` 确认 `handler.go` 无 `diagramsetapi` / `ToDiagramResponse` / `ToVersionResponse` |
| AC-2 | response JSON 兼容 | DTO 字段保留原 JSON tag，mapper 测试覆盖核心字段 |
| AC-3 | 回归通过 | `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过 |
