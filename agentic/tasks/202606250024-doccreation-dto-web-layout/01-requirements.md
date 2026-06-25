# 需求分析：拆出 web DTO 布局

## 背景

长期重构目标要求持续降低 `pkg/api/doccreation` 的热点文件压力，并提高 Module 的 Locality。前两轮已将 trace DTO 与 DLP DTO 分别拆到独立文件；当前 `dto.go`、`dto_requests.go`、`dto_responses.go` 仍承载 web search / project discovery 协议。该协议组在请求、响应和 mapper 上边界清晰，适合作为下一轮低风险切片。

## 目标

将 doc creation web search / project discovery 相关 request、response 类型与 run/snapshot mapper 从通用 DTO 文件中拆到独立文件：

- web search / project discovery request 类型集中到 `dto_web.go`。
- web search / project discovery response 类型集中到 `dto_web.go`。
- web search run / snapshot mapper 集中到 `dto_web.go`。
- 不改变任何 JSON 字段名、类型名或 handler / service 调用。

## 非目标

- 不改写 web search 业务逻辑。
- 不改写 project discovery 业务逻辑。
- 不移动 `toProjectDiscoveryCandidateResponses`，它当前贴近 `ProjectDiscoveryCandidate` Implementation，保留在 `project_discovery.go`。
- 不改写请求响应 JSON contract。
- 不处理 diagram asset、template、paradigm 等其他 DTO 组。

## 用户故事

作为维护 web search 和 project discovery 能力的工程师，我希望相关协议结构和 mapper 集中在一个文件中，这样调整搜索运行记录、快照返回或项目发现响应时，不需要在通用 DTO 文件中跨多个业务组搜索。

## 输入输出

- 输入：`dto_requests.go` 中 web request 类型、`dto_responses.go` 中 web / project discovery response 类型、`dto.go` 中 web mapper。
- 输出：新增 `pkg/api/doccreation/dto_web.go`，原热点文件行数下降，现有测试行为保持不变。

## 影响范围

- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`
- `pkg/api/doccreation/dto_web.go`（新增）
- 本任务文档目录

## 约束

- 先完成需求、现状与设计文档，再改业务代码。
- 保持类型名不变，避免 handler / service 调用变化。
- 保持 JSON tag 原样移动。
- 使用现有 web / project discovery 测试和 package 回归验证，不为纯移动新增测试。

## 风险

- 移动类型时可能遗漏 `encoding/json` import，导致编译失败。
- 移动 mapper 时可能遗漏 `models` import，导致编译失败。
- 若误改 JSON tag，可能造成 API consumer 行为漂移。

## 验收

- `dto_web.go` 包含 web search / project discovery request、response 类型和 web mapper。
- `dto.go` 不再直接包含 web search run / snapshot mapper。
- `dto_requests.go` 不再直接包含 web search / project discovery request 类型。
- `dto_responses.go` 不再直接包含 web search / project discovery response 类型。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
