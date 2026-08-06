# 需求分析：拆出写作范式读侧布局

## 背景

长期重构目标要求持续降低 `pkg/api/doccreation` 的大文件压力，并提高 Module 的 Depth、Locality 与可维护性。上一轮已将 Distillation prompt 构建从 `distill.go` 拆出；当前 `paradigm.go` 仍同时承载写作范式的读路径、写路径、发布指针、版本选择、可见性查询和响应组装。

## 目标

将写作范式读侧查询与响应组装相关 Implementation 从 `paradigm.go` 拆到独立文件，形成更清晰的内部 Module：

- 可见写作范式查询集中到读侧文件。
- 版本选择、公开版本与默认版本逻辑集中到读侧文件。
- 列表响应和版本响应组装集中到读侧文件。
- 不改变 `ListParadigms` / `GetParadigm` / `ListBoundParadigmDocuments` 等外部 Interface。

## 非目标

- 不改写请求响应结构。
- 不改写数据库查询条件。
- 不修改发布、创建、归档等写侧行为。
- 不引入新的 seam 或 Adapter。
- 不处理 `dto.go`、`dto_responses.go`、`web_search.go` 等其他热点。

## 用户故事

作为维护 `doccreation` 的工程师，我希望阅读 `paradigm.go` 时能清楚区分写作范式的写侧流程和读侧查询细节，从而在调整创建、发布、归档等行为时，不被版本选择和响应组装 helper 打断。

## 输入输出

- 输入：现有 `pkg/api/doccreation/paradigm.go` 中的读侧 helper。
- 输出：新增 `pkg/api/doccreation/paradigm_queries.go`，`paradigm.go` 行数下降，现有测试行为保持不变。

## 影响范围

- `pkg/api/doccreation/paradigm.go`
- `pkg/api/doccreation/paradigm_queries.go`（新增）
- 本任务文档目录

## 约束

- 先完成需求、现状与设计文档，再改业务代码。
- 保持 package 内未导出 Interface，不扩大公共接口。
- 保持 SQL 条件、排序、可见性 Scope、错误映射和响应字段不变。
- 使用现有测试覆盖，不为纯移动新增测试。

## 风险

- 移动 helper 时可能遗漏 import，导致编译失败。
- 若误改 visible / published / owner-only 版本选择规则，可能影响公开写作范式的可见性。
- 若误改 response mapper，可能造成前端字段缺失或列表行为漂移。

## 验收

- `paradigm.go` 不再直接包含读侧版本选择和响应组装 helper。
- `paradigm_queries.go` 集中承载读侧查询与响应组装 Implementation。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
