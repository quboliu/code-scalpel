# 需求分析：拆出 DLP DTO 布局

## 背景

长期重构目标要求持续降低 `pkg/api/doccreation` 的热点文件压力，并提高 Module 的 Locality。上一轮已将 trace DTO 拆到 `dto_trace.go`；当前 `dto.go` 与 `dto_responses.go` 仍是 DTO 聚合热点。DLP request / response / mapper 是连续成组的协议表达，适合作为下一轮低风险切片。

## 目标

将 doc creation DLP 相关 request、response 类型与 mapper 从通用 DTO 文件中拆到独立文件：

- DLP request 类型集中到 `dto_dlp.go`。
- DLP response 类型集中到 `dto_dlp.go`。
- DLP mapper 集中到 `dto_dlp.go`。
- 不改变任何 JSON 字段名、binding tag、类型名或 handler / service 调用。

## 非目标

- 不改写 DLP 扫描 / 脱敏业务逻辑。
- 不改写请求响应 JSON contract。
- 不改写 DLP scanner Adapter。
- 不处理 web search、diagram asset、template、paradigm 等其他 DTO 组。

## 用户故事

作为维护 DLP 扫描和脱敏能力的工程师，我希望 DLP 的协议结构和 mapper 在一个文件中，这样调整 DLP 响应字段或排查 DLP 输出时，不需要在通用 DTO 文件中跨多个业务组搜索。

## 输入输出

- 输入：`dto_requests.go` 中 DLP request 类型、`dto_responses.go` 中 DLP response 类型、`dto.go` 中 DLP mapper。
- 输出：新增 `pkg/api/doccreation/dto_dlp.go`，原热点文件行数下降，现有测试行为保持不变。

## 影响范围

- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`
- `pkg/api/doccreation/dto_dlp.go`（新增）
- 本任务文档目录

## 约束

- 先完成需求、现状与设计文档，再改业务代码。
- 保持类型名不变，避免 handler / service 调用变化。
- 保持 JSON tag 与 binding tag 原样移动。
- 使用现有 DLP 测试和 package 回归验证，不为纯移动新增测试。

## 风险

- 移动类型时可能遗漏 `encoding/json` import，导致编译失败。
- 移动 mapper 时可能遗漏 `models` import，导致编译失败。
- 若误改 JSON tag 或 binding tag，可能造成 API consumer 行为漂移。

## 验收

- `dto_dlp.go` 包含 DLP request、response 类型和 mapper。
- `dto.go` 不再直接包含 DLP mapper。
- `dto_requests.go` 不再直接包含 DLP request 类型。
- `dto_responses.go` 不再直接包含 DLP response 类型。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
