# 04-verification

任务：`202605301136-workbench-doc-stage6-doc-draw-integration`
验证日期：2026-05-30
结论：Stage 6 Doc/Draw 联动已通过标准验证。

## 静态与单元验证

- `gofmt` 已执行，覆盖 doccreation、diagramset、router 相关 Go 文件。
- `go test ./pkg/api/doccreation ./pkg/api/diagramset` 通过。
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- `node --check scripts/workbench-doc-draw-smoke.mjs` 通过。

## 容器级验证

- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` 通过。
- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` 通过。
- 健康检查通过：`health api=200 web=200`，端口为 API `8280`、Web `3200`。

## 回归验证

- Doc Creation API smoke 通过：`pass=24 fail=0 total=24`。
- Workbench Doc 浏览器 smoke 通过：manual-first 空态、创建 revision fixture、选择草稿、版本快照、版本对比均通过。
- Stage 5 Space 发布专项 smoke 复跑通过：`pass=21 fail=0 total=21`。

## Doc/Draw 专项验证

新增并执行 `scripts/workbench-doc-draw-smoke.mjs`，结果：`pass=14 fail=0 total=14`。

覆盖内容：

- 注册干净用户。
- 准备 source diagram set。
- 创建 Workbench Doc draft。
- 选择 diagram set 创建自动应用 plan。
- 生成 proposal 并自动应用。
- 验证 proposal preview 包含 `workbench-doc-diagram` marker。
- 验证 proposal preview 包含对应 engine 的 fenced code block。
- 验证 current revision markdown 包含 diagram marker。
- 调用 `POST /doc-creation/proposals/:id/diagrams` 保存图表资产。
- 验证保存后的 DiagramSet `source_kind=ai_generated`。
- 验证保存后的 DiagramSet engine 与 source diagram 一致。
- 验证 DiagramSetVersion `template_body` 来自 proposal 图表代码块。
- 验证 `/diagrams/:id/versions` 能列出新版本。
- 使用保存后的 DiagramSet 再次生成 doc plan，验证该资产可复用。

## 验证边界

- 本阶段实现的是 Doc Creation 到 Diagram Sets 的沉淀链路，不嵌入完整 Draw 编辑器。
- 真实 Draw Agent 跨 namespace runtime 调用仍后置；当前 trace 通过 proposal evidence 与 generated diagram asset provenance 表达。
- 图表 block 抽取支持标准 fenced code block；复杂 diagram AST patch 不在本阶段范围。
