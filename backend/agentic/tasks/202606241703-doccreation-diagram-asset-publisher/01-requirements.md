# 需求分析

## 背景

`doccreation` 是当前 `pkg/api` 中跨 module 依赖最重的区域之一。扫描发现 `doccreation.Service` 直接依赖 `diagramsetapi` 的 request / tag 类型，用于把 Proposal 里的 fenced diagram 保存为 DiagramSet 资产。上一轮已完成 Studio provider seam，本轮继续沿着“小切片、可验证”的方式收口 Doc Workbench 的外部 provider 依赖。

## 目标

- 将 `doccreation.Service` 对 `diagramsetapi.CreateDiagramSetRequest`、`CreateDiagramSetVersionRequest`、`DiagramTagInput` 的直接依赖收口为 doccreation 自己的窄 interface 和 request 类型。
- 保持 `SaveProposalDiagramAsset` 行为不变：默认标签、用户标签去重、图内容来源、version 内容元数据均保持。
- 新增 adapter 让真实 `diagramset.Service` 继续接入。
- 保留 handler / DTO 对 diagramset response 的依赖，作为后续切片处理。

## 非目标

- 不改变 `POST /doc-creation/proposals/:id/diagrams` 的 HTTP response JSON。
- 不改 `diagramset` module 的 create / version implementation。
- 不改 Proposal diagram block 解析逻辑。
- 不处理安全漏洞告警。

## 用户故事

作为维护者，我希望 Doc Workbench 保存图资产时只依赖“发布图资产”的能力，而不是知道 DiagramSet HTTP request DTO。这样后续替换 DiagramSet provider 或把图保存切到统一 agent tool 时，不需要在 doccreation service 内继续传播外部 module DTO。

## 输入输出

- 输入：`SaveProposalDiagramAsset`、`DiagramAssetPublisher`、diagramset create/version request types、现有 service tests。
- 输出：doccreation 内部 diagram asset request / tag 类型、diagramset adapter、service 测试更新、验证记录。

## 影响范围

- `pkg/api/doccreation/service.go`
- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation` 新增 adapter 文件
- `pkg/api/router.go`
- `agentic/tasks/202606241703-doccreation-diagram-asset-publisher/`

## 约束

- 遵守 `AGENTS.md`：先分析、设计，再实施与验证。
- 文档使用新加坡中文。
- 不扩大到 handler response DTO 收口。
- 保持现有测试通过。

## 风险

- request 字段映射遗漏可能导致保存后的 DiagramSet 缺少 name/source/tag。
- tag 去重和默认标签顺序若改变，会影响用户可见结果。
- adapter wiring 若遗漏，生产路由保存图资产会返回 publisher unavailable。

## 验收

- `pkg/api/doccreation/service.go` 不再 import `pkg/api/diagramset`。
- `DiagramAssetPublisher` 使用 doccreation 自己的 request/tag 类型。
- router 通过 adapter 注入真实 diagramset service。
- `go test -count=1 ./pkg/api/doccreation`、相关 API 包测试和 `go build ./cmd/server` 通过。
