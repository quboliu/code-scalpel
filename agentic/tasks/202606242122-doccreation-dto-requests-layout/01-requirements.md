# 需求分析

## 背景

`pkg/api/doccreation/dto.go` 当前约 1421 行，混合了 HTTP request DTO、response DTO、内部 record、以及 `toXResponse` 转换函数。此前 handler 与业务实现已按领域簇拆分，DTO 文件仍是 Doc Workbench 后端最明显的大文件之一。

## 目标

- 将所有 HTTP request DTO 从 `dto.go` 拆入 `dto_requests.go`。
- 保持请求字段、`json` tag、`binding` tag、类型名和服务签名完全不变。
- 降低 `dto.go` 的阅读负担，为后续 response / mapper 拆分创造空间。

## 非目标

- 不调整任何 HTTP 路由。
- 不重命名 `Draft` 历史请求类型。
- 不改变 `CreatePlanRequest` 中 `References` / `Command` 的语义。
- 不拆 response DTO 或 `toXResponse` 转换函数。

## 用户故事

作为维护者，我希望查看 HTTP 输入契约时可以直接进入 `dto_requests.go`，不用在 response 与转换函数中滚动定位。

作为后续重构执行者，我希望 request DTO 与 response DTO 分开，便于后续按 Document / Plan / Proposal / 写作范式继续拆分。

## 输入输出

- 输入：`dto.go` 顶部全部 `*Request` 类型。
- 输出：新增 `pkg/api/doccreation/dto_requests.go`，承载 request DTO；`dto.go` 保留 response DTO、record 与转换函数。

## 影响范围

- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`

## 约束

- 同包移动，不创建新的外部 seam。
- 不改变 JSON 契约和 validation 契约。
- 拆分后必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- import 调整遗漏可能导致编译失败。
- 移动时若误删注释或 tag，会改变请求契约。

## 验收标准

- `dto_requests.go` 包含当前所有 request DTO。
- `dto.go` 不再定义 `*Request` 类型。
- 验证命令通过。
