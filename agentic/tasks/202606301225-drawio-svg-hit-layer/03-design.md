# 设计方案

采用 A' P1 方案：继续保留一个 drawio embed iframe，iframe 只负责编辑与官方 SVG 导出；预览态隐藏 iframe，渲染 sanitized SVG 作为展示与批注命中层。编辑保存或 autosave 得到新 mxXML 后，只把 mxXML 交给 `onChange`，并触发重新导出 SVG。

前端新增三个纯能力：

- `sanitizeDrawioSvg`：DOMPurify SVG profile，保留 `data-cell-id`，剥离脚本、事件属性、`javascript:` 与外链 href。
- `parseDrawioCells`：从 mxXML 解析 `cellId -> {label, kind}`，支持 vertex/edge/group/other。
- `resolveDrawioTargets`：以 overlay 容器坐标下的 mark 命中展示 SVG 的 `[data-cell-id]`，commit 当刻把 targets 固定进 annotation。

`CanvasPane` 将 resolve API 升级为 `(mark, overlay) => capture + targets`。drawio 预览分支命中 targets；markdown/dsl 保持现有 selectedText 行为。`AiPanel` 发送 targets，drawio 有批注但所有 targets 为空时 fail-loud，中止本次发送。

后端 `AnnotationInput` 接收 targets。`buildAnnotationGrounding` 对 drawio 使用 targets 优先：有 targets 时只列权威命中 cell id、后端从 source 补 label/kind；无 targets 时输出 fail-loud 文案，不列节点清单/九宫格/坐标。源码块前增加约束：源码只供按 cell id 定位，不得用 mxGeometry 坐标反推用户框选目标。

兼容性：markdown/dsl/excalidraw 路径保持原先行为；drawio screenshot 仍不作为 cell 命中来源。
