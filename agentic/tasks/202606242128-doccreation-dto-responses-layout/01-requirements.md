# 需求分析

## 背景

`pkg/api/doccreation/dto.go` 已拆出 request DTO，但仍混合 HTTP response DTO、内部 record、mapper 与通用 helper。当前 `dto.go` 仍有 1244 行，维护者在审查输出契约时还要穿过 mapper implementation。

## 目标

- 将 `ErrorResponse` 与所有 HTTP response DTO 从 `dto.go` 拆入 `dto_responses.go`。
- 保持 response 类型名、字段、`json` tag 和嵌套关系完全不变。
- 让 `dto.go` 更接近 mapper / helper 文件，为后续重命名或继续拆 mapper 做准备。

## 非目标

- 不调整任何 HTTP 输出字段。
- 不改变 mapper 实现。
- 不拆 `templateVersionRecord`。
- 不改 handler、service 或测试调用点。

## 用户故事

作为维护者，我希望查看 Doc Workbench 输出契约时可以直接进入 `dto_responses.go`，而不是在 mapper 函数中定位类型。

作为后续重构执行者，我希望 response DTO 与 mapper implementation 分离，便于后续按业务簇进一步拆 mapper。

## 输入输出

- 输入：`dto.go` 中的 `ErrorResponse` 与所有 `*Response` 类型。
- 输出：新增 `pkg/api/doccreation/dto_responses.go`，承载输出契约；`dto.go` 保留内部 record、mapper 与 helper。

## 影响范围

- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_responses.go`

## 约束

- 同 package 移动，不创建新的外部 seam。
- 保持所有 JSON tag 和字段顺序。
- 拆分后必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- import 调整遗漏可能导致编译失败。
- 若移动时误改字段或 tag，会改变前端输出契约。

## 验收标准

- `dto_responses.go` 包含 `ErrorResponse` 与所有 `*Response` 类型。
- `dto.go` 不再定义 `*Response` 类型。
- 验证命令通过。
