# 需求分析

目标：实现 A' P1 drawio 受控 SVG 命中层。drawio 展示态渲染官方导出的 SVG，并在宿主 DOM 中命中 `data-cell-id`，把权威 cell targets 传给后端，由后端按 cell id 做 grounding。

非目标：不实现 P2 后端 drawio 导出服务，不自研 mxXML 到 SVG 渲染器，不做 headless embed 验证，不提交或推送 Git。

范围：只改 `code-scalpel-v2/` 与 `code-scalpel/`。前端新增 SVG sanitize、mxXML cell map、命中算法、DrawioBoard 双态和 AI targets/fail-loud；后端新增 targets DTO、drawio cell 解析和 targets 优先 grounding。

验收：前端 `npx tsc --noEmit` 与单测通过；后端 `go build ./...` 与 `go test ./pkg/api/drawchat/...` 通过；命中测试使用真实 drawio 导出 SVG fixture；尽力用本地服务完成 curl query 证据。
