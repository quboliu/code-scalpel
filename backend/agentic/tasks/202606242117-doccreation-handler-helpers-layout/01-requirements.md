# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已经按 Document / Plan / Proposal / DLP / Collaborator / 写作范式 / Template / Source 等业务簇拆出 handler 文件。当前主文件仍同时承载路由注册与共享 HTTP helper，导致读者进入路由入口时还要扫错误映射与鉴权参数解析细节。

## 目标

- 将 `handler.go` 中的共享 helper 拆入独立文件。
- 让 `handler.go` 更专注于 `Handler` 构造与 `/doc-creation` 路由注册。
- 不改变任何 HTTP 路由、响应结构、错误映射、鉴权行为或公开接口。

## 非目标

- 不重命名历史 `draft` 路由。
- 不调整 Document / Plan / Proposal / 写作范式等业务行为。
- 不重构 `dto.go`、`service_test.go` 或底层数据模型。

## 用户故事

作为维护者，我希望进入 `handler.go` 时能直接看到 Doc Workbench 的路由总览，而不是被通用 helper 细节打断。

作为后续重构执行者，我希望错误映射与参数解析集中在一个 helper 文件中，后续如果要调整 HTTP 错误契约，可以在单一位置评估影响。

## 输入输出

- 输入：当前 `pkg/api/doccreation/handler.go` 中的 `currentUserID`、`parseIDParam`、`writeServiceError`。
- 输出：新增 `handler_helpers.go`，承载上述 helper；`handler.go` 保留路由注册。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_helpers.go`

## 约束

- 保持 package 内未导出 helper 名称不变，避免扩大接口。
- 保持错误映射分支顺序与响应 payload 不变。
- 必须通过 `doccreation` 包测试、API/agent 相关测试、server 构建与 diff 空白检查。

## 风险

- import 调整错误会导致编译失败。
- 若移动时误改错误映射，可能改变 HTTP 行为。

## 验收标准

- `handler.go` 只保留 `Handler`、`NewHandler`、`RegisterRoutes` 与必要 import。
- `handler_helpers.go` 包含 `currentUserID`、`parseIDParam`、`writeServiceError`。
- 验证命令通过。
