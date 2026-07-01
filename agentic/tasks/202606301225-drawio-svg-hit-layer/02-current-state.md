# 现状分析

前端 `DrawioBoard.tsx` 已有单 iframe、embed JSON 协议、`requestExport`、`waitForReady`、load/save/export 事件处理和 mxXML source 守卫。当前仅支持 PNG/XML 导出，PNG 导出未先等待明确 `load`，没有宿主可控 SVG 展示层。

`CanvasPane.tsx` 目前只把 rect 传给 resolve，markdown 用 CodeMirror 坐标取文本，DSL 用 `svg text` 命中。`AnnotationOverlay.tsx` commit 时只保存 region/capture，没有 targets。

`AiPanel.tsx` 发送 draw-agent annotations 时只带 kind/region/comment/selected_text；drawio 批注 targets 为空时不会阻断。

后端 `pkg/api/drawchat/annotation.go` 仅解析 vertex 节点清单。drawio 有批注时会列完整节点清单和九宫格区域，容易诱导模型从 mxGeometry 坐标反推目标。
