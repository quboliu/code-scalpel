# 现状分析

## 当前实现位置

`pkg/api/doccreation/dto.go` 当前包含：

- `ErrorResponse`
- 所有 HTTP response DTO
- 内部 `templateVersionRecord`
- `toDocumentResponse`、`toPlanResponse`、`toDistillParadigmResponse` 等 mapper
- `rawOrDefault`、`uuidString`、`formatTime`、`timeString`

`pkg/api/doccreation/dto_requests.go` 已承载 HTTP request DTO。

## 关键路径

handler 调用 mapper 生成 response DTO 并写出 JSON；mapper 读取 `models` 与服务结果，填充 response DTO。

## 已知问题

Response DTO 是 HTTP 输出契约；mapper 是 model 到输出契约的转换 implementation。二者混在同一文件会造成两个问题：

- 审查输出契约时必须扫 mapper 细节。
- 修改 mapper 时容易误触契约结构。

## 影响上下游

本次只移动同 package 类型定义。Go 编译单元会合并同包文件，handler、service 与测试引用类型名不需要变更。

## 架构判断

`dto_responses.go` 不是新的 interface，而是输出契约的 locality 改善。它让 `dto.go` 剩余内容更接近 mapper implementation，有利于后续按业务簇拆分 mapper。
