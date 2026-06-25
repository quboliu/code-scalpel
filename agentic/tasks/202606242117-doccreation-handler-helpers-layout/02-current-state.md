# 现状分析

## 当前实现位置

- `pkg/api/doccreation/handler.go`
  - `Handler` 结构体与构造函数
  - `/doc-creation` 路由注册
  - `currentUserID`
  - `parseIDParam`
  - `writeServiceError`

## 关键路径

Doc Workbench HTTP 请求经 `RegisterRoutes` 注册后进入各业务 handler 文件。各 handler 在读取当前用户、解析 UUID 路由参数、写 service 错误响应时共同调用 `handler.go` 里的 helper。

## 已知问题

`handler.go` 已不再承载具体业务 handler，但仍混有共享 helper。它的 interface 对维护者来说仍包含两类知识：

- 路由入口知识：哪些路径挂到哪些 handler。
- HTTP helper 知识：鉴权读取、UUID 参数解析、service error 到 HTTP status 的映射。

这两个知识簇变更节奏不同，继续放在同一文件会降低 locality。

## 影响上下游

本次移动不改变 package 内符号名，不影响调用点。Go package 编译单元会自动合并同包文件，因此业务 handler 调用 helper 的方式不变。

## 架构判断

该 helper 文件不是新的外部 seam，只是 package 内部 implementation 的布局整理。删除它不会删除复杂度，错误映射仍会回到某个文件；因此它的价值在于 locality，而不是引入新 abstraction。
