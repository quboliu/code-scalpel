# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep doc-detail 保存机制 / MarkdownSourceEditor | 摸编辑器 autosave→update 链路 | onChange debounce 1500ms → onSave → api.documents.update |
| 2 | frontend-verify 驱动 Monaco（轮询等待 CDN ~18s）+ 键入 + autosave | 浏览器双向绑定实测 | space 4→5 + 标记 MATCH → PASS |
| 3 | curl 探 jsdelivr / chromium fetch | 排查 Monaco 不加载 | host 200；chromium 可达；只是 mount 慢需等待 |
| 4 | grep coverGradient（全仓） | 确认零引用 | 仅自身 + 单测 |
| 5 | Edit tag-color.ts / tag-color.test.ts | 删 coverGradient 函数/类型/单测 | 成功 |
| 6 | Write lib/lang-color.ts + Edit codesets 页 import | langColor 抽 lib | 成功 |
| 7 | Write lang-color.test.ts | 补单测 | 5 用例 |
| 8 | `npx tsc` + `npx vitest run` | 类型 + 单测 | tsc 0；20 passed |
| 9 | `docker compose build/up frontend` + frontend-verify | 部署 + 回归 | codesets 14 langDots、doc-collections 0 渐变、error=0 |
