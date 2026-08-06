FU3 blocked by environment; code side is implemented.

1. 需求分析摘要：按渐进式接入，默认 OFF，不破坏现有保存 / 加载 / dirty tracking。
2. 现状分析摘要：Markdown 路径是 `SpaceShell -> SpaceEditorHost -> MarkdownEditor`，保存仍由 `useSpaceFile` 的 draft 链路负责。
3. 设计方案摘要：`@udecode/plate-yjs` 查询 npm 失败，降级到 peers badge。
4. 实施内容：已新增 `useSpaceCollab`、Markdown collab prop、peers badge、toolbar “协作模式: ON / OFF”、`package.json` 依赖声明。
5. 验证结果：`npx tsc --noEmit` 只剩 `services-i18n.test.tsx` 历史 type debt；过滤该项后 0 新错。`git diff --check` 通过。
6. 交付总结与闭环结论：未完全闭环。阻塞是 `npm install --prefix web/app` 因 npm registry `EAI_AGAIN`/超时未完成，`package-lock.json` 未更新；前端启动因沙箱 `listen EPERM 127.0.0.1:3017` 无法做 console/save 冒烟。
