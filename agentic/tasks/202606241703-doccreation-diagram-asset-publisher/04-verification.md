# 验证说明

## 验证范围

本轮验证聚焦 `doccreation` 的 Diagram asset publisher seam 收口：

- `doccreation.Service` 不再直接引用 `diagramset` 的 create request、version request 和 tag DTO。
- router 通过 `doccreation.NewDiagramSetAssetPublisher` adapter 接入 `diagramset.Service`。
- 既有保存 Proposal 图表资产行为保持：默认 tag、用户 tag、版本正文来源与 proposal provenance 不变。

## 实际验证

1. `go test -count=1 ./pkg/api/doccreation`
   - 结果：通过。
   - 覆盖点：保存 Proposal 图表资产的 service 行为、缺少 publisher 的错误路径、adapter tag 转换测试。

2. `rg -n "diagramsetapi|pkg/api/diagramset|CreateDiagramSetRequest|CreateDiagramSetVersionRequest|DiagramTagInput|CreateAIGenerated\\(|CreateVersion\\(" pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go --glob '*.go'`
   - 结果：无匹配，`rg` exit 1 符合预期。
   - 结论：`service.go` 与 service fake 已脱离 `diagramset` 请求/标签 DTO。

3. `go test -count=1 ./pkg/api/... ./pkg/agent/...`
   - 结果：通过。
   - 覆盖点：API 与 agent 相关 package 回归。

4. `go build ./cmd/server`
   - 结果：通过。
   - 覆盖点：router 注入、server 主程序编译。

5. `git diff --check`
   - 结果：通过。
   - 覆盖点：patch whitespace 与基础 hygiene。

## 未覆盖项

- 未做浏览器级症状验证；本切片只调整 Go service seam 与 adapter 接入，没有前端交互变更。
- 未处理 GitHub/Dependabot 安全告警；此前已确认该类告警暂不在当前重构切片处理范围内。
