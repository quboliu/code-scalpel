# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已经过前几轮拆分，但仍同时承载 `Service` 构造、Proposal 查询、Proposal 图表资产保存、输入校验、markdown 渲染和 evidence helper。文件体量仍为 1295 行，阅读时需要在多个不相关概念之间跳转。

本轮继续做代码之外观感的结构处理：不重构业务逻辑，只把已经形成独立职责的 Proposal 图表资产保存切片移出 `service.go`。

## 目标

- 将 `SaveProposalDiagramAsset` 及其直接服务的图表资产发布接口、请求类型、内部 block 类型、block 解析和 tag 清洗移动到独立文件。
- 让 `service.go` 更接近只保留构造、依赖注入和暂未归档的通用 helper。
- 保持现有 handler、adapter、测试和导出接口行为不变。

## 非目标

- 不改变 Proposal、Diagram Set、Document Template、Plan 的领域语义。
- 不调整数据库查询、权限规则、错误映射或 HTTP handler。
- 不重写 markdown 渲染、evidence、patch 应用逻辑。
- 不处理 Dependabot 漏洞告警。

## 用户故事

作为维护者，我希望 Proposal 中“把生成图表保存为图表资产”的逻辑集中在一个文件中，这样定位图表资产保存链路时不需要穿过整个 `service.go`。

作为后续重构者，我希望 `service.go` 的剩余职责更清楚，后面可以继续按 Proposal、rendering、evidence 等方向拆分，而不是在一个大文件中做大面积改动。

## 输入输出

- 输入：当前 `pkg/api/doccreation/service.go` 中的 Proposal 图表资产保存相关代码。
- 输出：新增专门文件承载该切片，原有公开方法和类型名保持可用。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/proposal_diagrams.go`
- 本任务文档目录

## 约束

- 只做机械搬迁和必要 import 调整。
- 不改接口签名，不改错误值，不改测试期望。
- 任何行为变化都视为失败。

## 风险

- 搬迁类型时可能漏掉 adapter 或测试依赖的导出类型。
- import 移除不完整会造成 build 失败。
- `proposalDiagramBlock` 是内部类型，移动后仍需位于同 package，避免暴露面变化。

## 验收

- `SaveProposalDiagramAsset`、`DiagramAssetPublisher`、`CreateDiagramAssetRequest`、`CreateDiagramAssetVersionRequest`、`DiagramAssetTagInput`、`proposalDiagramBlock`、`extractProposalDiagramBlocks` 和 `diagramAssetTags` 位于新文件。
- `service.go` 不再承载 Proposal 图表资产保存方法和上述类型。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
