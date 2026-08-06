# 05 交付总结

本任务已完成代码层闭环，但真实 HTTP/browser 端到端验证受当前沙箱端口监听限制与“不重启部署容器”约束影响，未在本环境完成。

## 需求分析摘要

drawio 默认路径从 IR+Graphviz 改为 direct mxXML，是产品层面的架构决定。核心验收是恢复 drawio 原生自由摆放，并修复局部修改被 Graphviz 全图重排导致坐标漂移的问题；旧 IR+Graphviz 不能删除，只能变成 TACK 可选兜底。

## 现状分析摘要

原实现中 `generate_diagram_source` / `modify_diagram_source` 的 drawio 分支都硬编码进入 IR+Graphviz，且修改时缺少旧 IR 会让 LLM 重新生成完整 IR，再经 Graphviz 重排，导致纯样式局部修改也能引发全图坐标漂移。runtime config 与 agent config API 已有 Vision 模板可复用，drawtools 注册点原先没有注入 runtime config。

## 设计方案摘要

- 新增 `Diagram` runtime config，`drawio_layout_mode` 枚举为 `direct` / `ir_graphviz`，默认 `direct`。
- drawtools 通过 `RuntimeConfig` 注入在调用时读取模式。
- direct 生成走 mxXML prompt + `ValidateDrawioXML()` + 一次 repair。
- direct 修改优先执行 `cell_patches` 确定性直改；无 patch 时才走 LLM 全量重写 + XML 校验 repair。
- `ir_graphviz` 模式完整保留旧 `generateDrawioIR` / `editDrawioIR` / `renderDrawioIR` 管线。
- frontend-v2 TACK 模型页新增 drawio 生成引擎 select。

## 实施内容

- 后端新增 `DiagramSettings`、`DiagramPatch`、`PublicDiagramSettings`、`UpdateDiagram()`，并接入 `GET /agent/config` 与 `PUT /agent/config/diagram`。
- `drawtools.RegisterDrawTools()` 新增 runtime config 注入，生成/修改工具按配置切换路径。
- 新增 drawio XML 校验器，覆盖 XML well-formed、`mxGraphModel/root`、base cell、id 去重、vertex geometry、edge source/target 引用、重叠 warning。
- 新增 direct XML 生成/修改 repair helper。
- 新增 `cell_patches` 工具参数，支持 style key 合并与 `value` 替换，使用 token 级起始标签替换，避免 DOM marshal 改写其它 XML 字节。
- 扩展 drawio prompt 为直接 mxXML 生成规则，包括合法 `mxCell/mxGeometry/style`、布局间距、转义与大图完整性策略。
- frontend-v2 新增 `DiagramConfig` / `DiagramPatch` / `updateDiagram()`，TACK 模型页复用 `EditableConfig` 支持 select，并加入 drawio 引擎卡片。

## 验证结果

- `GOCACHE=/tmp/code-scalpel-go-build go build ./...`：通过，只有只读 module cache stat 警告。
- `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/runtimeconfig ./pkg/api/agent ./pkg/agent/tools/drawtools`：通过。
- `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/agent/tools/drawtools -run 'TestGenerateSourceToolDrawioDirectRepairsXML|TestModifySourceToolDrawioCellPatchesPreserveUnpatchedCells|TestGenerateSourceToolDrawioUsesIRRepairAndRenderer' -v`：通过。
- `GOCACHE=/tmp/code-scalpel-go-build go test ./...`：受沙箱限制失败，唯一失败为 `pkg/api/project` 的 `httptest.NewServer` 无法监听本地端口。
- 排除 `pkg/api/project` 后其余包全量测试：通过。
- `npx tsc --noEmit`：通过。
- `npx vitest run`：通过，9 个 test files / 40 个 tests。

## 闭环结论

代码层已完成：drawio 默认 direct，`ir_graphviz` 可选兜底保留，`cell_patches` 已验证能让非目标节点 XML 块逐字节不变，TACK 配置已接入。真实 HTTP/browser 端到端验证需要在允许本地监听端口或已部署测试环境中补做；本环境无法给出“drawio UI 真实打开”和“live TACK UI 截图”的症状级证据。

本地 commit 已尝试但未成功：backend 与 frontend-v2 的 `.git/index.lock` 都无法创建，报错为 `Read-only file system`。当前改动留在工作区，需在具备 `.git` 写权限的环境中提交。
