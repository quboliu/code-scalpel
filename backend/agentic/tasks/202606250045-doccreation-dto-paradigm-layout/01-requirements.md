# 需求分析：拆出写作范式 DTO 文件

## 背景

`pkg/api/doccreation/dto.go`、`dto_requests.go`、`dto_responses.go` 仍然聚合 Document、Plan、协作、template、写作范式等多组协议结构。写作范式相关 request、response 和 mapper 分散在三个通用 DTO 文件里，维护范式蒸馏、范式回合、范式版本和模板响应时需要跨文件搜索。

## 目标

- 新增写作范式 DTO 文件，集中 template / paradigm request、response 和 mapper。
- 保持现有 JSON contract、函数名、handler/service 调用点和测试行为不变。
- 继续降低通用 DTO 聚合文件的体积与认知负担。

## 非目标

- 不调整写作范式业务语义。
- 不调整 owner / visibility / publish / reference 语义。
- 不修改数据库 schema、handler 路由、service 流程或 LLM prompt。
- 不移动 `templateVersionRecord`，因为它是多个内部流程共享的 record，不是纯 DTO 类型。

## 用户故事

- 作为维护者，我希望修改写作范式 request / response 时能在一个文件里定位相关协议结构。
- 作为维护者，我希望 `dto_responses.go` 不再因为范式响应而持有 `pkg/paradigm` 依赖。
- 作为测试维护者，我希望现有 distill、paradigm、template 测试继续覆盖同一组 Interface。

## 输入输出

- 输入：`dto.go`、`dto_requests.go`、`dto_responses.go` 中的 template / paradigm DTO 和 mapper。
- 输出：新增 `dto_paradigm.go`，迁移写作范式协议分组。

## 影响范围

- `pkg/api/doccreation/dto_paradigm.go`
- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`

## 约束

- 必须保持包内符号名和 JSON tag 不变。
- 必须保持 handler、service、测试调用点不变。
- 必须先验证再提交推送。

## 风险

- `templateVersionRecord` 是共享内部类型，若误移到纯 DTO 文件会降低语义清晰度。
- `dto_responses.go` import 变更可能导致编译失败。
- 写作范式响应涉及 `paradigm.ParadigmDoc`，移动时必须保持类型引用不变。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
