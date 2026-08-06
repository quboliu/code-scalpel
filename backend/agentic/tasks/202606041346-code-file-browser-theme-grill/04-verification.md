# 04 验证记录

## 文档信息

- Task ID: 202606041346-code-file-browser-theme-grill
- 日期: 2026-06-04
- 验证人: Codex

## 1. 构建验证

- 在 `web/app` 执行 `npm run build`。
- 结果：通过。Next.js 生产构建完成，`/codesets/[id]/files` bundle 正常生成。
- 最终构建前已停止 dev server，避免 dev/build 同时写 `.next`。

## 2. 运行环境

- 前端：当前工作区 `NEXT_PUBLIC_API_URL=http://localhost:8080 npm run dev -- --hostname 0.0.0.0 --port 3000`。
- 后端 API：本机 `http://localhost:8080/api/v1`。
- 验证项目：`ba927a56-422f-4b14-ac05-af72bc28f7f1`（`zod (default sample)`）。
- 用户要求后已停止 3100 验证方式，最终验收全部打 `http://localhost:3000`。

## 3. Code File Browser 截图级验收

脚本：`agentic/tasks/202606041346-code-file-browser-theme-grill/verify-code-file-browser.cjs`

覆盖场景：

- light 短 JSON：`.changeset/config.json`
- light 长 TS + target line：`packages/zod/src/v3/types.ts?line=120`
- dark 短 JSON：`.changeset/config.json`
- dark 长 TS + target line：`packages/zod/src/v3/types.ts?line=120`

结果：通过。

关键证据：

- light 主题变量：`--fb-bg=#fbfaf7`，`--fb-bg-status=#ebe6dc`，`--fb-indicator=#b8874d`。
- dark 主题变量：`--fb-bg=#10100f`，`--fb-bg-status=#171614`，`--fb-indicator=#d4a574`。
- 长文件 minimap 保持可见，宽度约 `80px`；短文件 minimap 视觉宽度为 `0`，符合安静策略。
- target line 跳转修正后，状态栏显示 `Ln 120, Col 1`，截图视口可见行号 `[119,120,121,122,123,124,125,126]`。
- 页面未残留 `#007acc` 文本泄漏。
- `files.code-theme` 刷新后保持 `dark`。
- `CONSOLE_ERRORS: 0`。

截图产物：

- `screenshots/files-light-short-json.png`
- `screenshots/files-light-long-ts-target.png`
- `screenshots/files-dark-short-json.png`
- `screenshots/files-dark-long-ts-target.png`

## 4. 其他 Monaco surface 回归

脚本：`agentic/tasks/202606041346-code-file-browser-theme-grill/verify-other-monaco-surfaces.cjs`

覆盖顺序：

- 先进入 Code File Browser dark 主题作为 baseline。
- 再跳转 Draw source、Skill JSON、Doc Markdown source、Space Markdown split。

结果：主题隔离断言通过。

关键证据：

- Draw / Skill / Doc / Space 的可见 Monaco 均为普通 `vs` 类，背景为 `rgb(255, 255, 254)`。
- 这些页面均无 `.code-file-browser-monaco` wrapper。
- 这些页面均无 `--fb-bg` 文件浏览器主题根残留。
- DOM 中未残留 `code-scalpel-light` / `code-scalpel-dark` 主题名。

已知非本任务 console warning：

- Skill 弹窗现有 `DialogContent` 缺 `DialogTitle`，触发 2 条 Radix accessibility warning。
- Space live Markdown 现有 Plate 表格结构警告：`<tr>` 直接位于 `<table>` 下。
- 以上 warning 在本轮仅作为其他页面既有问题记录；Code File Browser 自身验收为 `CONSOLE_ERRORS: 0`。

截图产物：

- `screenshots-other-monaco/baseline-file-browser-dark.png`
- `screenshots-other-monaco/draw-source-monaco-after-file-browser-dark.png`
- `screenshots-other-monaco/skill-json-monaco-after-file-browser-dark.png`
- `screenshots-other-monaco/doc-markdown-monaco-after-file-browser-dark.png`
- `screenshots-other-monaco/space-markdown-split-monaco-after-file-browser-dark.png`

## 5. 人工截图复核

- 初次截图复核发现 target line 虽然 Monaco API position 已到 120，但截图仍停留在文件顶部。
- 已修正为 `setPosition`、`revealLineInCenter`、`setScrollTop` 和延迟重放，并在脚本中增加可见行号断言。
- 修正后浅色/深色长文件截图均可见 120 行高亮。

## 6. 验证结论

本任务验收通过。Code File Browser 已达到截图级验收标准；其他 Monaco surface 没有被本轮品牌化主题污染。`3000` 当前运行的是本工作区 Next dev server。
