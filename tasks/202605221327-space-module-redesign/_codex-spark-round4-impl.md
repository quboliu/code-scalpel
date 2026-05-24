## 改动文件清单
- `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx`：新增 100 行（新文件）
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`：84 增加 / 30 删除
- `web/app/src/__tests__/space/markdown-live-render.test.tsx`：新增 41 行（新文件）

## 验证结果
- `tsc`：exit code `0`，命令 `cd web/app && npx tsc --noEmit` 无类型报错
- `markdown-roundtrip`：exit code `0`，用例统计 `1 file, 9 passed`
- `markdown-live-render`：exit code `0`，用例统计 `1 file, 1 passed`，覆盖 `h1/strong/code/del/table/blockquote/li` 等语义标签断言

## 风险或异常
- `@udecode/plate-core/react` 当前版本没有导出 `withProps`，按你给的骨架要求我补了本地兼容 `withProps` 包装器（先行保留语义后续可按上游有无导出同步清理）。
- 测试初次运行 `markdown-live-render` 时出现 `useNodeAttributes` 运行时异常（`className` 读取 undefined），原因是自定义包装器未透传 Plate 的 `children props`，已修正为透传后通过。
