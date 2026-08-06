# 04 验证记录

## 文档信息

- Task ID: 202606041537-revert-file-browser-theme
- 日期: 2026-06-04
- 验证人: Codex

## 1. 构建验证

- 命令：`rm -rf .next && npm run build`
- 结果：通过。
- 说明：构建前已停止 `3000` 上的 Next dev server，避免 `.next` 被并发写入。

## 2. 部署验证

- 最终部署命令：`HOSTNAME=0.0.0.0 PORT=3000 NEXT_PUBLIC_API_URL=http://localhost:8080 node .next/standalone/server.js`
- 结果：通过，ready 时间约 `41ms`。
- 当前 `http://localhost:3000` 运行的是回退后的 standalone production server。
- 说明：曾短暂使用 `next dev` 部署到 3000，导致点击不同模块时触发按路由现场编译，出现明显延迟；该部署方式已停止并替换为 production standalone。

## 2.1 响应时间回归验证

通过 `curl` 对主要路由量测 HTTP 响应时间：

- `/`：`0.060647s`
- `/codesets`：`0.009878s`
- `/tasks`：`0.008141s`
- `/skills`：`0.005023s`
- `/workbench`：`0.004324s`
- `/codesets/ba927a56-422f-4b14-ac05-af72bc28f7f1/files?path=.changeset%2Fconfig.json`：`0.052914s`

standalone server 日志无 `Compiling /...` 输出，确认不再处于 dev 编译模式。

## 3. 回退行为验证

脚本：`agentic/tasks/202606041537-revert-file-browser-theme/verify-reverted-file-browser.cjs`

覆盖：

- `light` 模式打开 `.changeset/config.json`
- `dark` 模式打开 `.changeset/config.json`

结果：通过。

关键证据：

- light editor class：`vs`
- dark editor class：`vs-dark`
- 状态栏变量恢复为 `--fb-bg-status=#007acc`
- indicator 恢复为 `--fb-indicator=#007fd4`
- DOM 不再包含 `code-scalpel-light` / `code-scalpel-dark`
- DOM 不再包含 `.code-file-browser-monaco`
- `CONSOLE_ERRORS: 0`

截图产物：

- `screenshots/reverted-light-file-browser.png`
- `screenshots/reverted-dark-file-browser.png`

## 4. 人工截图复核

已查看 `screenshots/reverted-light-file-browser.png`。页面视觉回到旧的浅色 Monaco 编辑器和蓝色状态栏。

## 5. 验证结论

回退验收通过。Code File Browser 功能行为已恢复到 `88ec9dc2^` 对应状态；历史提交未被删除。
